/* اختبارات دليلي (jsdom + محاكاة fetch لـ Supabase) — تشغيل:
   npm install jsdom   (مرة واحدة، في أي مجلد)
   NODE_PATH=<مجلد node_modules> node tests/daleeli.test.mjs
   المحاكاة بتقلد REST/Auth/Storage في الذاكرة، بلا شبكة حقيقية. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch {
  console.error('jsdom غير مثبتة. ثبّتها: npm install jsdom ثم شغّل بـ NODE_PATH');
  process.exit(2);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8')
  .replace(/<script src="https:[^"]*"><\/script>/g, '')
  .replace(/<script src="js\/[^"]*"><\/script>/g, '')
  .replace(/<link[^>]*fonts[^>]*>/g, '')
  .replace(/<link[^>]*leaflet[^>]*>/g, '');

const dom = new JSDOM(html, {
  url: 'http://localhost/',
  runScripts: 'dangerously',
  pretendToBeVisual: true
});
const { window } = dom;
const { document } = window;
window.scrollTo = () => {};
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
window.confirm = () => true;

/* ---------- محاكاة Supabase في الذاكرة ---------- */
const now = Date.now();
const mins = (m) => new Date(now - m * 60000).toISOString();
const authUsers = [
  { id: 'u-admin', email: 'admin@test.sd', password: 'admin123', name: 'الأدمن' },
  { id: 'u-owner-1', email: 'owner1@test.sd', password: 'owner123', name: 'أحمد محمد' }
];
const profiles = [
  { id: 'u-admin', name: 'الأدمن', email: 'admin@test.sd', role: 'admin', created_at: mins(5000) },
  { id: 'u-owner-1', name: 'أحمد محمد', email: 'owner1@test.sd', role: 'owner', created_at: mins(4000) }
];
let seq = 100;
const stations = [];
const fuelStatus = [];
function addStation(name, hood, approval, featured, petrol, diesel, contact) {
  const id = 'st-' + (++seq);
  stations.push({
    id, name, neighborhood: hood, lat: 14.03 + seq / 10000, lng: 35.38,
    owner_id: 'u-owner-1', approval_status: approval, contact: contact || null,
    photo_url: null, featured: Boolean(featured),
    featured_until: featured ? new Date(now + 7 * 86400000).toISOString() : null,
    created_at: mins(1000 - seq)
  });
  fuelStatus.push(
    { station_id: id, fuel: 'petrol', status: petrol, updated_at: mins(seq % 50 + 5) },
    { station_id: id, fuel: 'diesel', status: diesel, updated_at: mins(seq % 40 + 5) }
  );
  return id;
}
const stNour = addStation('طرمبة النور', 'حي النصر', 'approved', true, 'available', 'available', '0900000000');
addStation('طرمبة السلام', 'وسط المدينة', 'approved', false, 'crowded', 'unavailable');
addStation('طرمبة الجامعة', 'حي الجامعة', 'approved', false, 'long_queue', 'available');
addStation('طرمبة المطار', 'حي المطار', 'approved', false, 'unavailable', 'crowded');
addStation('طرمبة ديم النور', 'ديم النور', 'approved', true, 'available', 'long_queue');
addStation('طرمبة الثورة', 'حي الثورة', 'approved', false, 'closed', 'closed');
addStation('طرمبة الصوفي', 'حي الصوفي', 'approved', false, 'crowded', 'available');
addStation('طرمبة الكرامة', 'حي الكرامة', 'approved', false, 'available', 'unavailable');
addStation('طرمبة الرياض', 'حي الرياض', 'pending', false, 'available', 'unavailable');
addStation('طرمبة الأندلس', 'حي الأندلس', 'rejected', false, 'unavailable', 'unavailable');
const ads = [
  { id: 'ad-1', title: 'إعلان زيوت', photo_url: null, link: null,
    expires_at: new Date(now + 86400000).toISOString(), created_at: mins(60) },
  { id: 'ad-2', title: 'إعلان منتهي', photo_url: null, link: null,
    expires_at: mins(60), created_at: mins(120) }
];

function jsonRes(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === null ? '' : JSON.stringify(body))
  };
}
function userFromAuth(headers) {
  const auth = headers.Authorization || headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  if (!token.startsWith('tok-')) return null;
  return authUsers.find((u) => u.id === token.slice(4)) || null;
}
function profileOf(user) { return profiles.find((p) => p.id === user.id); }
function visibleStations(user) {
  if (!user) return stations.filter((s) => s.approval_status === 'approved');
  if (profileOf(user).role === 'admin') return stations.slice();
  return stations.filter((s) => s.approval_status === 'approved' || s.owner_id === user.id);
}
function withFuel(list) {
  return list.map((s) => ({
    ...s,
    fuel_status: fuelStatus.filter((f) => f.station_id === s.id)
      .map((f) => ({ fuel: f.fuel, status: f.status, updated_at: f.updated_at }))
  }));
}

window.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  const method = opts.method || 'GET';
  const headers = opts.headers || {};
  const body = opts.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : null;
  const user = userFromAuth(headers);

  if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
    const found = authUsers.find((x) => x.email === body.email && x.password === body.password);
    if (!found) return jsonRes(400, { message: 'Invalid login credentials' });
    return jsonRes(200, {
      access_token: 'tok-' + found.id, refresh_token: 'ref-' + found.id,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: found.id, email: found.email }
    });
  }
  if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'refresh_token') {
    const found = authUsers.find((x) => 'ref-' + x.id === body.refresh_token);
    if (!found) return jsonRes(400, { message: 'Invalid refresh token' });
    return jsonRes(200, {
      access_token: 'tok-' + found.id, refresh_token: 'ref-' + found.id,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: found.id, email: found.email }
    });
  }
  if (u.pathname === '/auth/v1/signup') {
    if (authUsers.some((x) => x.email === body.email)) {
      return jsonRes(422, { message: 'User already registered' });
    }
    const id = 'u-new-' + (++seq);
    const name = (body.data && body.data.name) || body.email.split('@')[0];
    authUsers.push({ id, email: body.email, password: body.password, name });
    profiles.push({ id, name, email: body.email, role: 'owner', created_at: new Date().toISOString() });
    return jsonRes(200, {
      access_token: 'tok-' + id, refresh_token: 'ref-' + id,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id, email: body.email }
    });
  }
  if (u.pathname === '/auth/v1/logout') return jsonRes(204, null);
  if (u.pathname.startsWith('/storage/v1/object/')) return jsonRes(200, { Key: u.pathname });

  const table = u.pathname.replace('/rest/v1/', '');
  if (table === 'profiles' && method === 'GET') {
    let rows = profiles.slice();
    if (u.searchParams.get('id')) rows = rows.filter((p) => 'eq.' + p.id === u.searchParams.get('id'));
    if (u.searchParams.get('role')) rows = rows.filter((p) => 'eq.' + p.role === u.searchParams.get('role'));
    return jsonRes(200, rows);
  }
  if (table === 'stations' && method === 'GET') {
    let rows = visibleStations(user);
    for (const key of ['approval_status', 'owner_id', 'id']) {
      const v = u.searchParams.get(key);
      if (v) rows = rows.filter((s) => 'eq.' + s[key] === v);
    }
    return jsonRes(200, withFuel(rows));
  }
  if (table === 'stations' && method === 'POST') {
    const row = { id: 'st-' + (++seq), created_at: new Date().toISOString(), ...body[0] };
    stations.push(row);
    return jsonRes(201, [row]);
  }
  if (table === 'stations' && method === 'PATCH') {
    const id = (u.searchParams.get('id') || '').replace('eq.', '');
    const row = stations.find((s) => s.id === id);
    if (!row) return jsonRes(200, []);
    Object.assign(row, body);
    return jsonRes(200, [row]);
  }
  if (table === 'stations' && method === 'DELETE') {
    const id = (u.searchParams.get('id') || '').replace('eq.', '');
    const i = stations.findIndex((s) => s.id === id);
    if (i >= 0) stations.splice(i, 1);
    return jsonRes(204, null);
  }
  if (table === 'fuel_status' && method === 'GET') {
    const rows = fuelStatus.slice()
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
      .slice(0, Number(u.searchParams.get('limit') || 12))
      .map((f) => {
        const st = stations.find((s) => s.id === f.station_id);
        return { ...f, stations: st ? { name: st.name, owner_id: st.owner_id } : null };
      });
    return jsonRes(200, rows);
  }
  if (table === 'fuel_status' && method === 'POST') {
    const out = [];
    for (const item of body) {
      let row = fuelStatus.find((f) => f.station_id === item.station_id && f.fuel === item.fuel);
      if (!row) { row = { ...item, updated_at: new Date().toISOString() }; fuelStatus.push(row); }
      else { row.status = item.status; row.updated_at = new Date().toISOString(); }
      out.push(row);
    }
    return jsonRes(201, out);
  }
  if (table === 'ads' && method === 'GET') {
    const isAdmin = user && profileOf(user).role === 'admin';
    const rows = ads.filter((a) => isAdmin || !a.expires_at || new Date(a.expires_at) > new Date());
    return jsonRes(200, rows);
  }
  if (table === 'ads' && method === 'POST') {
    const row = { id: 'ad-' + (++seq), created_at: new Date().toISOString(), ...body[0] };
    ads.push(row);
    return jsonRes(201, [row]);
  }
  if (table === 'ads' && method === 'DELETE') {
    const id = (u.searchParams.get('id') || '').replace('eq.', '');
    const i = ads.findIndex((a) => a.id === id);
    if (i >= 0) ads.splice(i, 1);
    return jsonRes(204, null);
  }
  return jsonRes(404, { code: 'PGRST205', message: "Could not find the table 'public." + table + "' in the schema cache" });
};

for (const file of ['js/config.js', 'js/data.js', 'js/map.js', 'js/app.js']) {
  const script = document.createElement('script');
  script.textContent = readFileSync(join(root, file), 'utf8');
  document.body.appendChild(script);
}
document.dispatchEvent(new window.Event('DOMContentLoaded'));
const tick = () => new Promise((r) => setTimeout(r, 30));
await tick(); await tick(); await tick();

let passed = 0; let failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('✓', name); }
  else { failed++; console.log('✗', name); }
}
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
async function go(hash) { window.location.hash = hash; await tick(); await tick(); await tick(); }
function submit(form) {
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

/* التنقل والدخول المخفي وإنشاء الحساب */
check('الناف السفلي بالترتيب: رئيسية، طرمبات، خريطة، عن دليلي',
  $$('.bottom-nav a').map((a) => a.dataset.nav).join(',') === 'home,stations,map,about');
check('لا رابط دخول ظاهر للزوار',
  !$$('a').some((a) => (a.getAttribute('href') || '').includes('#/login')));
check('ما في حسابات تجريبية في شاشة الدخول',
  !document.body.textContent.includes('daleeli.demo') && !document.body.textContent.includes('admin123'));
check('نموذج إنشاء حساب صاحب موجود', Boolean($('#signupForm')));

/* الرئيسية من Supabase (المحاكاة) */
check('عنوان الرئيسية', document.body.textContent.includes('وين تلقى الوقود اليوم؟'));
check('بانر الإعلان وشريحة الحجز', $('#adTrack').textContent.includes('مكان إعلانك هنا'));
check('الإعلان المنتهي مخفي من البانر', !$('#adTrack').textContent.includes('إعلان منتهي'));
check('قسم آخر التحديثات فيه بطاقات', $$('#homeRecent .station-card').length > 0);
check('قسم المميزة ظاهر', !$('#featuredSection').hidden);
check('الطرمبة قيد المراجعة ما ظاهرة للعامة',
  !$('#view-home').textContent.includes('طرمبة الرياض'));
check('الإحصائيات تعد المعتمدة فقط (8)', $('#heroStats').textContent.includes('8'));

/* الدليل */
await go('#/stations');
check('الدليل يعرض 8 معتمدة', $$('#stationList .station-card').length === 8);
$('#searchInput').value = 'النور';
$('#searchInput').dispatchEvent(new window.Event('input', { bubbles: true }));
check('البحث يفلتر', $$('#stationList .station-card').length >= 1 &&
  $('#stationList').textContent.includes('النور'));
$('#searchInput').value = '';
$('#searchInput').dispatchEvent(new window.Event('input', { bubbles: true }));
$('#fuelFilter').value = 'petrol';
$('#statusFilter').value = 'available';
$('#statusFilter').dispatchEvent(new window.Event('change', { bubbles: true }));
check('فلتر وقود+حالة', $$('#stationList .station-card').length >= 1);
$('#fuelFilter').value = ''; $('#statusFilter').value = '';
$('#sortSelect').value = 'name';
$('#sortSelect').dispatchEvent(new window.Event('change', { bubbles: true }));
const names = $$('#stationList .station-name').map((n) => n.textContent);
check('الترتيب بالاسم', names.join('|') === [...names].sort((a, b) => a.localeCompare(b, 'ar')).join('|'));

/* التفاصيل */
await go('#/station/' + stNour);
check('التفاصيل فيها تواصل واتساب', $('#stationDetails').innerHTML.includes('wa.me/0900000000'));

/* إنشاء حساب صاحب جديد من #/login */
await go('#/login');
$('#signupName').value = 'صاحب جديد';
$('#signupEmail').value = 'new@test.sd';
$('#signupPassword').value = 'secret123';
submit($('#signupForm')); await tick(); await tick(); await tick();
check('إنشاء حساب يفتح لوحة الصاحب', !$('#view-owner').hidden);
$('#ownName').value = 'طرمبة صاحب جديد';
$('#ownNeighborhood').value = 'حي الاختبار';
$('#ownLat').value = '14.03'; $('#ownLng').value = '35.38';
submit($('#ownerStationForm')); await tick(); await tick(); await tick();
check('تسجيل الصاحب الجديد قيد المراجعة',
  $('#ownerStations').textContent.includes('طرمبة صاحب جديد') &&
  $('#ownerStations').textContent.includes('قيد المراجعة'));
await go('#/stations');
check('المسجلة حديثاً ما ظاهرة للعامة', !$('#stationList').textContent.includes('طرمبة صاحب جديد'));

/* خروج ودخول صاحب قديم وتحديث وقود */
await go('#/owner');
$('#logoutBtn').click(); await tick(); await tick();
await go('#/login');
$('#loginEmail').value = 'owner1@test.sd';
$('#loginPassword').value = 'owner123';
submit($('#loginForm')); await tick(); await tick(); await tick();
check('دخول الصاحب يفتح لوحته', !$('#view-owner').hidden);
check('الصاحب يشوف طرمبته قيد المراجعة', $('#ownerStations').textContent.includes('طرمبة الرياض'));
const opt = $$('#ownerStations .status-option')
  .find((b) => b.dataset.station === stNour && b.dataset.fuel === 'petrol' && b.dataset.status === 'crowded');
opt.click(); await tick(); await tick(); await tick();
check('تحديث الوقود بضغطة يصل لقاعدة البيانات',
  fuelStatus.find((f) => f.station_id === stNour && f.fuel === 'petrol').status === 'crowded');

/* دخول أدمن وموافقة ورفض وإضافة */
$('#logoutBtn').click(); await tick(); await tick();
await go('#/login');
$('#loginEmail').value = 'admin@test.sd';
$('#loginPassword').value = 'admin123';
submit($('#loginForm')); await tick(); await tick(); await tick();
check('دخول الأدمن يفتح لوحته', !$('#view-admin').hidden);
check('طلبات معلقة ظاهرة للأدمن', $('#adminPending').textContent.includes('طرمبة صاحب جديد'));
check('نشاط التحديثات ظاهر', $('#adminActivity').textContent.length > 10);
const approveBtn = $$('#adminPending [data-approve]')
  .find((b) => b.closest('.admin-station').textContent.includes('طرمبة صاحب جديد'));
approveBtn.click(); await tick(); await tick(); await tick();
await go('#/stations');
check('بعد الموافقة تظهر للعامة', $('#stationList').textContent.includes('طرمبة صاحب جديد'));
await go('#/admin');
const rejectBtn = $$('#adminPending [data-reject]')
  .find((b) => b.closest('.admin-station').textContent.includes('طرمبة الرياض'));
rejectBtn.click(); await tick();
$('#confirmYes').click(); await tick(); await tick(); await tick();
check('رفض الطلب بحوار تأكيد', !$('#adminPending').textContent.includes('طرمبة الرياض'));
$('#stName').value = 'طرمبة الأدمن';
$('#stNeighborhood').value = 'وسط المدينة';
$('#stLat').value = '14.033'; $('#stLng').value = '35.383';
submit($('#addStationForm')); await tick(); await tick(); await tick();
await go('#/stations');
check('إضافة الأدمن تظهر فوراً', $('#stationList').textContent.includes('طرمبة الأدمن'));

/* دخول خاطئ */
await go('#/admin');
$('#logoutBtn').click(); await tick(); await tick();
await go('#/login');
$('#loginEmail').value = 'admin@test.sd';
$('#loginPassword').value = 'wrong-pass';
submit($('#loginForm')); await tick(); await tick();
check('الدخول الخاطئ رسالة عربية', !$('#loginError').hidden &&
  $('#loginError').textContent.includes('ما صحيحة'));

console.log(`\n${passed} ناجح، ${failed} فاشل`);
process.exit(failed ? 1 : 0);
