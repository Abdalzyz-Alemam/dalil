/* ============================================================
   دليلي — طبقة البيانات على Supabase (حقيقية)
   ------------------------------------------------------------
   الاتصال عبر REST/Auth/Storage بـ fetch، والإعدادات في
   js/config.js (رابط + مفتاح عام فقط). الحماية بسياسات RLS
   في supabase/schema.sql. ما في بيانات تجريبية هنا.
   ============================================================ */
'use strict';

/* الحالات المعتمدة */
const STATUSES = {
  available:   { label: 'متوفر',     color: '#168653' },
  crowded:     { label: 'زحمة',      color: '#d97706' },
  long_queue:  { label: 'صف طويل',   color: '#9c3d12' },
  unavailable: { label: 'غير متوفر', color: '#dc2626' },
  closed:      { label: 'مغلقة',     color: '#475569' }
};

/* أنواع الوقود المعتمدة */
const FUELS = {
  petrol: 'بنزين',
  diesel: 'جازولين'
};

/* مركز القضارف التقريبي */
const GEDAREF_CENTER = [14.0333, 35.3833];

/* صورة افتراضية مولّدة محلياً (SVG) بشكل محطة وقود بسيط.
   كل طرمبة تاخد لون مظلة مختلف حسب معرّفها، فالبطاقات ما تبقى نسخ.
   الصور الحقيقية بتترفع لـ Supabase Storage. */
const PHOTO_PALETTES = [
  { sky: '#dbe7f3', canopy: '#F07818', body: '#10243A' },
  { sky: '#e3efe6', canopy: '#168653', body: '#173a2a' },
  { sky: '#f3e8db', canopy: '#92580a', body: '#3a2a17' },
  { sky: '#e6e1f0', canopy: '#4c3a75', body: '#241a3e' },
  { sky: '#f0e0e0', canopy: '#9c3d12', body: '#3e1d10' },
  { sky: '#ddeef0', canopy: '#14666e', body: '#10333a' }
];
function defaultStationPhoto(station) {
  const key = String((station && (station.id || station.name)) || 'daleeli');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const p = PHOTO_PALETTES[hash % PHOTO_PALETTES.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">` +
    `<rect width="640" height="360" fill="${p.sky}"/>` +
    `<circle cx="548" cy="64" r="30" fill="#f2c14e"/>` +
    `<rect y="288" width="640" height="72" fill="#c9d2dc"/>` +
    `<rect y="288" width="640" height="6" fill="#aebac7"/>` +
    `<rect x="70" y="96" width="500" height="26" rx="6" fill="${p.canopy}"/>` +
    `<rect x="70" y="122" width="500" height="8" fill="${p.body}"/>` +
    `<rect x="104" y="130" width="16" height="158" fill="${p.body}"/>` +
    `<rect x="520" y="130" width="16" height="158" fill="${p.body}"/>` +
    `<rect x="196" y="196" width="64" height="92" rx="8" fill="#ffffff" stroke="${p.body}" stroke-width="5"/>` +
    `<rect x="208" y="210" width="40" height="30" rx="4" fill="${p.sky}"/>` +
    `<rect x="212" y="252" width="32" height="10" rx="3" fill="${p.canopy}"/>` +
    `<rect x="380" y="196" width="64" height="92" rx="8" fill="#ffffff" stroke="${p.body}" stroke-width="5"/>` +
    `<rect x="392" y="210" width="40" height="30" rx="4" fill="${p.sky}"/>` +
    `<rect x="396" y="252" width="32" height="10" rx="3" fill="${p.canopy}"/>` +
    `<path d="M260 214c26 4 34 22 30 44" fill="none" stroke="${p.body}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M444 214c26 4 34 22 30 44" fill="none" stroke="${p.body}" stroke-width="6" stroke-linecap="round"/>` +
    `<rect x="292" y="150" width="56" height="40" rx="6" fill="${p.body}"/>` +
    `<path d="M320 158c6 8 12 15 12 22a12 12 0 1 1-24 0c0-7 6-14 12-22z" fill="#f2c14e"/>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* الطرمبة مميزة فعلياً؟ (مفعّلة وما انتهت مدتها) */
function isFeaturedActive(station) {
  if (!station || !station.featured) return false;
  if (!station.featuredUntil) return true;
  const until = new Date(station.featuredUntil).getTime();
  return isFinite(until) && until > Date.now();
}

/* الإعلان نشط؟ (ما انتهت مدته) */
function isAdActive(ad) {
  if (!ad) return false;
  if (!ad.expiresAt) return true;
  const until = new Date(ad.expiresAt).getTime();
  return isFinite(until) && until > Date.now();
}

/* صورة إعلان افتراضية مولّدة محلياً (SVG) لما الأدمن ما يرفع صورة. */
const AD_PALETTES = [
  { bg: '#10243A', band: '#F07818', soft: '#1b3a63' },
  { bg: '#173a2a', band: '#c98a12', soft: '#1f4d38' }
];
function defaultAdPhoto(ad) {
  const key = String((ad && (ad.id || ad.title)) || 'ad');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const p = AD_PALETTES[hash % AD_PALETTES.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420">` +
    `<rect width="960" height="420" fill="${p.bg}"/>` +
    `<circle cx="850" cy="60" r="150" fill="${p.soft}"/>` +
    `<circle cx="90" cy="390" r="120" fill="${p.soft}"/>` +
    `<rect x="0" y="330" width="960" height="14" fill="${p.band}"/>` +
    `<rect x="392" y="120" width="176" height="150" rx="14" fill="#ffffff"/>` +
    `<rect x="416" y="146" width="128" height="62" rx="8" fill="${p.soft}"/>` +
    `<rect x="432" y="226" width="96" height="16" rx="5" fill="${p.band}"/>` +
    `<path d="M568 160c34 6 46 30 40 62" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round"/>` +
    `<text x="480" y="86" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="bold" fill="#ffffff">إعلان</text>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* ============================================================
   الاتصال بـ Supabase (REST + Auth + Storage عبر fetch)
   الإعدادات في js/config.js — رابط + مفتاح عام فقط.
   الحماية الحقيقية بسياسات RLS في supabase/schema.sql.
   ============================================================ */
const SESSION_KEY = 'daleeli-supabase-session-v1';
const PROFILE_KEY = 'daleeli-supabase-profile-v1';

function sbConfig() {
  const cfg = (typeof window !== 'undefined' && window.DALEELI_CONFIG) || {};
  return {
    url: String(cfg.supabaseUrl || '').replace(/\/+$/, ''),
    key: String(cfg.supabasePublishableKey || '')
  };
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveSession(session) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* تجاهل */ }
}

function saveProfile(profile) {
  try {
    if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    else localStorage.removeItem(PROFILE_KEY);
  } catch (e) { /* تجاهل */ }
}

/* ترجمة أخطاء Supabase لرسائل عربية واضحة */
function sbError(status, body, fallback) {
  const msg = (body && (body.message || body.msg || body.error_description || body.error)) || '';
  const code = (body && body.code) || '';
  if (code === 'PGRST205' || code === '42P01' || /Could not find the table/i.test(msg)) {
    return new Error('قاعدة البيانات لسه ما اتجهزت. شغّل ملف supabase/schema.sql في Supabase SQL Editor أولاً، وبعدين حدّث الصفحة.');
  }
  if (/Invalid login credentials/i.test(msg)) {
    return new Error('البريد أو كلمة المرور ما صحيحة');
  }
  if (/Email not confirmed/i.test(msg)) {
    return new Error('بريدك لسه ما اتأكد. افتح رسالة التأكيد في بريدك، أو عطّل تأكيد البريد من إعدادات Supabase Auth.');
  }
  if (/already registered|already exists/i.test(msg)) {
    return new Error('البريد ده مسجل قبل كده، سجل دخول بيه');
  }
  if (/Password should be at least/i.test(msg)) {
    return new Error('كلمة المرور قصيرة، خليها 6 حروف أو أكتر');
  }
  if (status === 401 || status === 403) {
    return new Error('ما عندك صلاحية للعملية دي، أو جلستك انتهت. سجل دخول من جديد.');
  }
  if (/row-level security/i.test(msg)) {
    return new Error('العملية مرفوضة بسياسات الحماية. تأكد إنك صاحب الطرمبة أو الأدمن.');
  }
  return new Error(fallback || 'حصلت مشكلة في الاتصال بقاعدة البيانات. جرّب تاني.');
}

async function sbFetch(path, options) {
  const { url, key } = sbConfig();
  if (!url || !key) throw new Error('إعدادات Supabase ناقصة في js/config.js');
  const opts = options || {};
  const session = loadSession();
  const headers = Object.assign({ apikey: key }, opts.headers || {});
  if (session && session.access_token) {
    headers.Authorization = 'Bearer ' + session.access_token;
  }
  if (opts.body !== undefined && !(opts.body instanceof Blob)) {
    headers['Content-Type'] = 'application/json';
  }
  let res;
  try {
    res = await fetch(url + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body === undefined ? undefined
        : (opts.body instanceof Blob ? opts.body : JSON.stringify(opts.body))
    });
  } catch (e) {
    throw new Error('ما في اتصال بالإنترنت أو الخادم ما بيرد. تأكد من شبكتك وجرّب تاني.');
  }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
  if (!res.ok) throw sbError(res.status, body, opts.errorMessage);
  return body;
}

function rest(path, options) {
  return sbFetch('/rest/v1/' + path, options);
}

/* تجديد الجلسة لو قربت تنتهي */
async function ensureFreshSession() {
  const session = loadSession();
  if (!session || !session.refresh_token) return session;
  const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
  if (expiresAt && expiresAt - Date.now() > 60000) return session;
  try {
    const data = await sbFetch('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token },
      errorMessage: 'جلستك انتهت، سجل دخول من جديد'
    });
    const fresh = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
      user: data.user
    };
    saveSession(fresh);
    return fresh;
  } catch (e) {
    saveSession(null);
    saveProfile(null);
    return null;
  }
}

async function fetchProfile(userId, email) {
  const rows = await rest(
    'profiles?select=id,name,email,role&id=eq.' + encodeURIComponent(userId) + '&limit=1'
  );
  if (rows && rows[0]) {
    const profile = {
      id: rows[0].id,
      name: rows[0].name,
      email: rows[0].email || email || '',
      role: rows[0].role
    };
    saveProfile(profile);
    return profile;
  }
  /* profile لسه ما اتعمل (trigger ما اشتغل أو SQL ما اتنفذ) */
  throw new Error('حسابك موجود لكن ملفك في قاعدة البيانات ما جاهز. تأكد إن ملف supabase/schema.sql اتنفذ، وبعدين سجل دخول من جديد.');
}

async function storeAuthSession(data) {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at,
    user: data.user
  };
  saveSession(session);
  return fetchProfile(data.user.id, data.user.email);
}

/* ---------- تحويل صفوف قاعدة البيانات لشكل التطبيق ---------- */
function mapStation(row) {
  const fuels = (row.fuel_status || [])
    .map((f) => ({
      stationId: row.id,
      fuel: f.fuel,
      status: f.status,
      updatedAt: f.updated_at
    }))
    .sort((a, b) => a.fuel.localeCompare(b.fuel));
  const station = {
    id: row.id,
    name: row.name,
    neighborhood: row.neighborhood,
    lat: row.lat,
    lng: row.lng,
    ownerId: row.owner_id,
    approvalStatus: row.approval_status || 'pending',
    contact: row.contact || null,
    photo: row.photo_url || null,
    featured: Boolean(row.featured),
    featuredUntil: row.featured_until || null,
    createdAt: row.created_at,
    fuels,
    lastUpdatedAt: fuels.reduce((max, f) => (f.updatedAt > max ? f.updatedAt : max), '')
  };
  station.hasCustomPhoto = Boolean(station.photo);
  station.photo = station.photo || defaultStationPhoto(station);
  station.featuredActive = isFeaturedActive(station);
  return station;
}

function mapAd(row) {
  const ad = {
    id: row.id,
    title: row.title,
    photo: row.photo_url || null,
    link: row.link || null,
    expiresAt: row.expires_at || null,
    createdAt: row.created_at
  };
  ad.active = isAdActive(ad);
  ad.photo = ad.photo || defaultAdPhoto(ad);
  return ad;
}

const STATION_SELECT = 'stations?select=*,fuel_status(*)';

/* ---------- الصور: رفع لـ Storage أو رابط جاهز ---------- */
function cleanPhoto(photo) {
  const value = String(photo || '').trim();
  if (!value) return null;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) return value;
  throw new Error('الصورة لازم تكون ملف صورة أو رابط يبدأ بـ http');
}

function dataURLToBlob(dataURL) {
  const [meta, base64] = dataURL.split(',');
  const type = (meta.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

async function uploadPhoto(user, bucket, dataURL) {
  await ensureFreshSession();
  const blob = dataURLToBlob(dataURL);
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  const path = user.id + '/' + Date.now().toString(36) + '-' +
    Math.random().toString(36).slice(2, 8) + '.' + ext;
  await sbFetch('/storage/v1/object/' + bucket + '/' + path, {
    method: 'POST',
    headers: { 'Content-Type': blob.type, 'x-upsert': 'true' },
    body: blob,
    errorMessage: 'رفع الصورة فشل. تأكد إن حاويات التخزين اتعملت بملف schema.sql.'
  });
  return sbConfig().url + '/storage/v1/object/public/' + bucket + '/' + path;
}

/* undefined = خلي الصورة زي ما هي، '' = احذفها، data URL = ارفعها، رابط = استخدمه */
async function resolvePhoto(user, bucket, photo) {
  if (photo === undefined) return undefined;
  const clean = cleanPhoto(photo);
  if (!clean) return null;
  if (clean.startsWith('data:')) return uploadPhoto(user, bucket, clean);
  return clean;
}

function cleanAdLink(link) {
  const value = String(link || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const digits = value.replace(/[^\d]/g, '');
  if (digits.length >= 9 && digits.length <= 15 && /^[+\d][\d\s-]*$/.test(value)) {
    return 'https://wa.me/' + digits;
  }
  throw new Error('وجهة الإعلان لازم تكون رابط يبدأ بـ http أو رقم واتساب');
}

const APPROVAL_STATUSES = {
  approved: 'معتمدة',
  pending: 'قيد المراجعة',
  rejected: 'مرفوضة'
};

function cleanContact(contact) {
  const value = String(contact || '').trim();
  if (!value) return null;
  const digits = value.replace(/[^\d]/g, '');
  if (digits.length < 9 || digits.length > 15) {
    throw new Error('رقم التواصل ما صحيح، اكتبه بأرقام كاملة');
  }
  return value;
}

function validateStationFields({ name, neighborhood, lat, lng }) {
  const clean = {
    name: String(name || '').trim(),
    neighborhood: String(neighborhood || '').trim(),
    lat: Number(lat), lng: Number(lng)
  };
  if (clean.name.length < 3) throw new Error('اسم الطرمبة قصير، اكتبه كاملاً');
  if (!clean.neighborhood) throw new Error('الحي مطلوب');
  if (!isFinite(clean.lat) || clean.lat < -90 || clean.lat > 90) throw new Error('خط العرض ما صحيح');
  if (!isFinite(clean.lng) || clean.lng < -180 || clean.lng > 180) throw new Error('خط الطول ما صحيح');
  return clean;
}

async function insertFuelRows(stationId, petrolStatus, dieselStatus) {
  await rest('fuel_status', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: [
      { station_id: stationId, fuel: 'petrol', status: petrolStatus || 'unavailable' },
      { station_id: stationId, fuel: 'diesel', status: dieselStatus || 'unavailable' }
    ]
  });
}

/* ============================================================
   واجهة البيانات — نفس أسماء النسخة التجريبية، على Supabase
   ============================================================ */
const DaleeliDB = {

  /* الطرمبات العامة: المعتمدة فقط (RLS بتحجب غيرها أصلاً) */
  async getStations() {
    await ensureFreshSession();
    const rows = await rest(STATION_SELECT + '&approval_status=eq.approved&order=created_at.asc');
    return rows.map(mapStation)
      .sort((a, b) => Number(b.featuredActive) - Number(a.featuredActive));
  },

  async getAllStations(user) {
    if (!user || user.role !== 'admin') throw new Error('كل الطرمبات للأدمن فقط');
    await ensureFreshSession();
    const rows = await rest(STATION_SELECT + '&order=created_at.asc');
    return rows.map(mapStation);
  },

  async getOwnerStations(user) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    await ensureFreshSession();
    const filter = user.role === 'admin' ? '' : '&owner_id=eq.' + encodeURIComponent(user.id);
    const rows = await rest(STATION_SELECT + filter + '&order=created_at.asc');
    return rows.map(mapStation);
  },

  async getStation(id, user) {
    await ensureFreshSession();
    const rows = await rest(STATION_SELECT + '&id=eq.' + encodeURIComponent(id) + '&limit=1');
    if (!rows || !rows[0]) return null;
    const station = mapStation(rows[0]);
    if (station.approvalStatus === 'approved') return station;
    if (user && (user.role === 'admin' || station.ownerId === user.id)) return station;
    return null;
  },

  async getNeighborhoods() {
    const stations = await this.getStations();
    return [...new Set(stations.map((s) => s.neighborhood))].sort();
  },

  async updateFuelStatus(user, stationId, fuel, status) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    if (!STATUSES[status]) throw new Error('حالة غير معروفة');
    if (!FUELS[fuel]) throw new Error('نوع وقود غير معروف');
    await ensureFreshSession();
    const rows = await rest('fuel_status?on_conflict=station_id,fuel', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: [{ station_id: stationId, fuel, status }]
    });
    const row = rows && rows[0];
    return {
      stationId, fuel, status,
      updatedAt: row ? row.updated_at : new Date().toISOString()
    };
  },

  /* الأدمن يضيف طرمبة معتمدة فوراً */
  async addStation(user, { name, neighborhood, lat, lng, ownerId, petrolStatus, dieselStatus, photo, featured, featuredUntil, contact }) {
    if (!user || user.role !== 'admin') throw new Error('الإضافة للأدمن فقط');
    await ensureFreshSession();
    const fields = validateStationFields({ name, neighborhood, lat, lng });
    const photoUrl = await resolvePhoto(user, 'station-photos', photo);
    const rows = await rest('stations', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: [{
        ...fields,
        owner_id: ownerId || null,
        approval_status: 'approved',
        contact: cleanContact(contact),
        photo_url: photoUrl || null,
        featured: Boolean(featured),
        featured_until: featured && featuredUntil ? new Date(featuredUntil).toISOString() : null
      }]
    });
    const station = mapStation({ ...rows[0], fuel_status: [] });
    await insertFuelRows(station.id, petrolStatus, dieselStatus);
    return station;
  },

  /* صاحب الطرمبة يسجل طرمبته: pending لحد موافقة الأدمن */
  async registerStation(user, { name, neighborhood, lat, lng, petrolStatus, dieselStatus, photo, contact }) {
    if (!user || user.role !== 'owner') throw new Error('تسجيل الطرمبة لأصحاب الطرمبات فقط');
    await ensureFreshSession();
    const fields = validateStationFields({ name, neighborhood, lat, lng });
    const photoUrl = await resolvePhoto(user, 'station-photos', photo);
    const rows = await rest('stations', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: [{
        ...fields,
        owner_id: user.id,
        approval_status: 'pending',
        contact: cleanContact(contact),
        photo_url: photoUrl || null,
        featured: false,
        featured_until: null
      }]
    });
    const station = mapStation({ ...rows[0], fuel_status: [] });
    await insertFuelRows(station.id, petrolStatus, dieselStatus);
    return station;
  },

  async updateStation(user, stationId, { name, neighborhood, lat, lng, photo, contact, approvalStatus }) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    await ensureFreshSession();
    const fields = validateStationFields({ name, neighborhood, lat, lng });
    const patch = { ...fields };
    if (contact !== undefined) patch.contact = cleanContact(contact);
    const photoUrl = await resolvePhoto(user, 'station-photos', photo);
    if (photoUrl !== undefined) patch.photo_url = photoUrl;
    /* تعديل المرفوضة بيرجعها للمراجعة (التريغر بيسمح بالانتقال ده بس) */
    if (approvalStatus === 'pending') patch.approval_status = 'pending';
    const rows = await rest('stations?id=eq.' + encodeURIComponent(stationId), {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: patch
    });
    if (!rows || !rows[0]) throw new Error('ما قدرنا نعدّل الطرمبة، تأكد من صلاحيتك');
    return mapStation({ ...rows[0], fuel_status: [] });
  },

  async setStationApproval(user, stationId, approvalStatus) {
    if (!user || user.role !== 'admin') throw new Error('الاعتماد للأدمن فقط');
    if (!APPROVAL_STATUSES[approvalStatus]) throw new Error('حالة اعتماد غير معروفة');
    await ensureFreshSession();
    const rows = await rest('stations?id=eq.' + encodeURIComponent(stationId), {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: { approval_status: approvalStatus }
    });
    if (!rows || !rows[0]) throw new Error('الطرمبة ما موجودة');
    return mapStation({ ...rows[0], fuel_status: [] });
  },

  async getActivity(user, limit) {
    if (!user || user.role !== 'admin') throw new Error('النشاط للأدمن فقط');
    await ensureFreshSession();
    const [rows, owners] = await Promise.all([
      rest('fuel_status?select=station_id,fuel,status,updated_at,stations(name,owner_id)' +
        '&order=updated_at.desc&limit=' + (limit || 12)),
      this.getOwners()
    ]);
    const ownerById = Object.fromEntries(owners.map((o) => [o.id, o]));
    return rows.map((f) => ({
      stationId: f.station_id,
      fuel: f.fuel,
      status: f.status,
      updatedAt: f.updated_at,
      stationName: f.stations ? f.stations.name : 'طرمبة محذوفة',
      ownerName: f.stations && ownerById[f.stations.owner_id]
        ? ownerById[f.stations.owner_id].name : 'بدون صاحب'
    }));
  },

  async updateStationMarketing(user, stationId, { photo, featured, featuredUntil }) {
    if (!user || user.role !== 'admin') throw new Error('الصورة والتمييز للأدمن فقط');
    await ensureFreshSession();
    const patch = {};
    const photoUrl = await resolvePhoto(user, 'station-photos', photo);
    if (photoUrl !== undefined) patch.photo_url = photoUrl;
    if (featured !== undefined) patch.featured = Boolean(featured);
    patch.featured_until = patch.featured && featuredUntil
      ? new Date(featuredUntil).toISOString()
      : null;
    const rows = await rest('stations?id=eq.' + encodeURIComponent(stationId), {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: patch
    });
    if (!rows || !rows[0]) throw new Error('الطرمبة ما موجودة');
    return mapStation({ ...rows[0], fuel_status: [] });
  },

  async deleteStation(user, stationId) {
    if (!user || user.role !== 'admin') throw new Error('الحذف للأدمن فقط');
    await ensureFreshSession();
    await rest('stations?id=eq.' + encodeURIComponent(stationId), {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
  },

  /* ---------- إعلانات البانر ---------- */
  async getAds() {
    await ensureFreshSession();
    const rows = await rest('ads?select=*&order=created_at.desc');
    return rows.map(mapAd).filter((ad) => ad.active);
  },

  async getAllAds() {
    await ensureFreshSession();
    const rows = await rest('ads?select=*&order=created_at.desc');
    return rows.map(mapAd);
  },

  async addAd(user, { title, photo, link, expiresAt }) {
    if (!user || user.role !== 'admin') throw new Error('إضافة الإعلانات للأدمن فقط');
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('عنوان الإعلان مطلوب');
    await ensureFreshSession();
    const photoUrl = await resolvePhoto(user, 'ad-photos', photo);
    const expires = expiresAt ? new Date(expiresAt).toISOString() : null;
    if (expires && !isFinite(new Date(expires).getTime())) {
      throw new Error('تاريخ الانتهاء ما صحيح');
    }
    const rows = await rest('ads', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: [{
        title: cleanTitle,
        photo_url: photoUrl || null,
        link: cleanAdLink(link),
        expires_at: expires
      }]
    });
    return mapAd(rows[0]);
  },

  async deleteAd(user, adId) {
    if (!user || user.role !== 'admin') throw new Error('حذف الإعلانات للأدمن فقط');
    await ensureFreshSession();
    await rest('ads?id=eq.' + encodeURIComponent(adId), {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
  },

  async getOwners() {
    await ensureFreshSession();
    const rows = await rest('profiles?select=id,name,email,role&role=eq.owner&order=created_at.asc');
    return rows.map((o) => ({ id: o.id, name: o.name, email: o.email || '', role: o.role }));
  },

  /* إنشاء حساب صاحب من لوحة الأدمن عبر Auth signup.
     الجلسة الراجعة بتتتجاهل عشان جلسة الأدمن ما تتغير.
     الأفضل دايماً: الصاحب يعمل حسابه بنفسه من #/login. */
  async addOwner(user, { name, email, password }) {
    if (!user || user.role !== 'admin') throw new Error('إنشاء الحسابات للأدمن فقط');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('اسم صاحب الطرمبة مطلوب');
    const adminSession = loadSession();
    const data = await sbFetch('/auth/v1/signup', {
      method: 'POST',
      body: { email: cleanEmail, password, data: { name: cleanName } },
      errorMessage: 'إنشاء الحساب فشل. خلي صاحب الطرمبة يعمل حسابه بنفسه من رابط الدخول.'
    });
    saveSession(adminSession);
    const newUser = data.user || data;
    return { id: newUser.id, name: cleanName, email: cleanEmail, role: 'owner' };
  },

  /* ---------- الحسابات والجلسة ---------- */
  async login(email, password) {
    const data = await sbFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: String(email || '').trim().toLowerCase(), password }
    });
    return storeAuthSession(data);
  },

  /* إنشاء حساب صاحب طرمبة جديد من #/login.
     لو تأكيد البريد مفعّل، بيرجع needsConfirmation بدون جلسة. */
  async signup(name, email, password) {
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) throw new Error('اكتب اسمك كاملاً');
    const data = await sbFetch('/auth/v1/signup', {
      method: 'POST',
      body: {
        email: String(email || '').trim().toLowerCase(),
        password,
        data: { name: cleanName }
      }
    });
    if (data.access_token && data.user) {
      return { user: await storeAuthSession(data), needsConfirmation: false };
    }
    return { user: null, needsConfirmation: true };
  },

  async logout() {
    const session = loadSession();
    saveSession(null);
    saveProfile(null);
    if (session && session.access_token) {
      try {
        const { url, key } = sbConfig();
        await fetch(url + '/auth/v1/logout', {
          method: 'POST',
          headers: { apikey: key, Authorization: 'Bearer ' + session.access_token }
        });
      } catch (e) { /* الخروج المحلي كفاية */ }
    }
  },

  currentUser() {
    if (!loadSession()) return null;
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  },

  /* استعادة الجلسة عند فتح التطبيق: تجديد + تحديث الملف من الخادم */
  async restoreSession() {
    const session = await ensureFreshSession();
    if (!session || !session.user) return null;
    try {
      return await fetchProfile(session.user.id, session.user.email);
    } catch (e) {
      /* الشبكة واقعة: نستخدم الملف المحفوظ مؤقتاً */
      return this.currentUser();
    }
  }
};

/* وقت نسبي بالعربي: «قبل 12 دقيقة» بصيغة بسيطة */
function timeAgo(iso) {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'هسع';
  if (diffMin === 1) return 'قبل دقيقة';
  if (diffMin === 2) return 'قبل دقيقتين';
  if (diffMin < 60) return `قبل ${diffMin} دقيقة`;
  const hours = Math.floor(diffMin / 60);
  if (hours === 1) return 'قبل ساعة';
  if (hours === 2) return 'قبل ساعتين';
  if (hours < 24) return `قبل ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'قبل يوم' : `قبل ${days} يوم`;
}
