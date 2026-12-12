/* اختبارات دليلي (jsdom) — تشغيل:
   npm install jsdom   (مرة واحدة، في أي مجلد)
   NODE_PATH=<مجلد node_modules> node tests/daleeli.test.mjs
   أو: node tests/daleeli.test.mjs لو jsdom مثبتة جنب المشروع */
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

for (const file of ['js/data.js', 'js/map.js', 'js/app.js']) {
  const script = document.createElement('script');
  script.textContent = readFileSync(join(root, file), 'utf8');
  document.body.appendChild(script);
}
document.dispatchEvent(new window.Event('DOMContentLoaded'));
const tick = () => new Promise((r) => setTimeout(r, 30));
await tick(); await tick();

let passed = 0; let failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('✓', name); }
  else { failed++; console.log('✗', name); }
}
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
async function go(hash) { window.location.hash = hash; await tick(); await tick(); }
function submit(form) {
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

/* التنقل والدخول المخفي */
check('الناف السفلي بالترتيب: رئيسية، طرمبات، خريطة، عن دليلي',
  $$('.bottom-nav a').map((a) => a.dataset.nav).join(',') === 'home,stations,map,about');
check('لا رابط دخول ظاهر للزوار',
  !$$('a').some((a) => (a.getAttribute('href') || '').includes('#/login')));

/* الرئيسية */
check('عنوان الرئيسية الجديد', document.body.textContent.includes('وين تلقى الوقود اليوم؟'));
check('بانر الإعلان وشريحة الحجز', $('#adTrack').textContent.includes('مكان إعلانك هنا'));
check('قسم آخر التحديثات فيه بطاقات', $$('#homeRecent .station-card').length > 0);
check('قسم المميزة ظاهر', !$('#featuredSection').hidden);
check('الطرمبة قيد المراجعة ما ظاهرة للعامة',
  !$('#view-home').textContent.includes('طرمبة الرياض'));
check('الإحصائيات تعد المعتمدة فقط (8)', $('#heroStats').textContent.includes('8'));

/* الدليل: بحث/فلتر/ترتيب */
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
$('#sortSelect').value = 'recent';
$('#sortSelect').dispatchEvent(new window.Event('change', { bubbles: true }));
check('الترتيب بالأحدث يعمل', $$('#stationList .station-card').length === 8);

/* الخريطة: تبديل قائمة/خريطة */
await go('#/map');
$('#listModeBtn').click(); await tick();
check('وضع القائمة في الخريطة', !$('#mapStationList').hidden && $('#mapWrap').hidden);
$('#mapModeBtn').click(); await tick();
check('وضع الخريطة يرجع', !$('#mapWrap').hidden);

/* التفاصيل مع التواصل */
await go('#/station/st-1');
check('التفاصيل فيها تواصل واتساب', $('#stationDetails').innerHTML.includes('wa.me/0900000000'));
await go('#/station/st-9');
check('تفاصيل قيد المراجعة مخفية عن الزائر',
  $('#stationDetails').textContent.includes('ما موجودة'));

/* دخول صاحب وتسجيل طرمبة */
await go('#/login');
$('#loginEmail').value = 'owner1@daleeli.demo';
$('#loginPassword').value = 'owner123';
submit($('#loginForm')); await tick(); await tick();
check('دخول الصاحب يفتح لوحته', !$('#view-owner').hidden);
check('الصاحب يشوف طرمبته قيد المراجعة', $('#ownerStations').textContent.includes('قيد المراجعة'));
$('#ownName').value = 'طرمبة الاختبار';
$('#ownNeighborhood').value = 'حي الاختبار';
$('#ownLat').value = '14.03'; $('#ownLng').value = '35.38';
submit($('#ownerStationForm')); await tick(); await tick();
check('تسجيل الصاحب يظهر قيد المراجعة في لوحته',
  $('#ownerStations').textContent.includes('طرمبة الاختبار'));
await go('#/stations');
check('المسجلة حديثاً ما ظاهرة للعامة', !$('#stationList').textContent.includes('طرمبة الاختبار'));

/* تحديث وقود من الصاحب */
await go('#/owner');
const opt = $$('#ownerStations .status-option')
  .find((b) => b.dataset.station === 'st-1' && b.dataset.fuel === 'petrol' && b.dataset.status === 'crowded');
opt.click(); await tick(); await tick();
check('تحديث الوقود بضغطة', $('#ownerStations').textContent.includes('زحمة'));

/* خروج ودخول أدمن وموافقة */
$('#logoutBtn').click(); await tick();
await go('#/login');
$('#loginEmail').value = 'admin@daleeli.demo';
$('#loginPassword').value = 'admin123';
submit($('#loginForm')); await tick(); await tick();
check('دخول الأدمن يفتح لوحته', !$('#view-admin').hidden);
check('طلبات معلقة ظاهرة للأدمن', $('#adminPending').textContent.includes('طرمبة الاختبار'));
check('نشاط التحديثات ظاهر', $('#adminActivity').textContent.length > 10);
const approveBtn = $$('#adminPending [data-approve]')
  .find((b) => b.closest('.admin-station').textContent.includes('طرمبة الاختبار'));
approveBtn.click(); await tick(); await tick();
await go('#/stations');
check('بعد الموافقة تظهر للعامة', $('#stationList').textContent.includes('طرمبة الاختبار'));

/* رفض طلب */
await go('#/admin');
const rejectBtn = $$('#adminPending [data-reject]')[0];
if (rejectBtn) {
  rejectBtn.click(); await tick();
  $('#confirmYes').click(); await tick(); await tick();
  check('رفض الطلب بحوار تأكيد', !$('#adminPending').textContent.includes('طرمبة الرياض'));
} else check('رفض الطلب بحوار تأكيد', false);

/* إضافة أدمن مباشرة = معتمدة فوراً */
$('#stName').value = 'طرمبة الأدمن';
$('#stNeighborhood').value = 'وسط المدينة';
$('#stLat').value = '14.033'; $('#stLng').value = '35.383';
submit($('#addStationForm')); await tick(); await tick();
await go('#/stations');
check('إضافة الأدمن تظهر فوراً', $('#stationList').textContent.includes('طرمبة الأدمن'));

console.log(`\n${passed} ناجح، ${failed} فاشل`);
process.exit(failed ? 1 : 0);
