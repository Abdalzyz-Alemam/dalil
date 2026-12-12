/* ============================================================
   دليلي — طبقة البيانات (Demo)
   ------------------------------------------------------------
   دي طبقة بيانات تجريبية محلية (localStorage) بشكل واجهة
   تشبه Supabase، عشان الاستبدال بعدين يكون ساهل:
   كل دالة هنا حتتبدل باستدعاء supabase.from(...) بنفس الاسم
   ونفس شكل النتيجة. شوف README لخطوات الربط وسياسات RLS.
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
   الصور الحقيقية بعدين في Supabase Storage (شوف README). */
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

/* صورة إعلان افتراضية مولّدة محلياً (SVG) — للبيانات التجريبية
   ولما الأدمن ما يرفع صورة. مكتوب عليها «إعلان تجريبي» بوضوح. */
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
    `<text x="480" y="86" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="bold" fill="#ffffff">إعلان تجريبي</text>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const DB_KEY = 'daleeli-demo-db-v1';
const SESSION_KEY = 'daleeli-demo-session-v1';

/* إعلانات تجريبية للبانر — أسماء عامة، ما إعلانات حقيقية */
function seedAds(now) {
  return [
    { id: 'ad-1', title: 'إعلان تجريبي — محطة وقود', photo: null, link: null,
      expiresAt: new Date(now + 30 * 86400000).toISOString(),
      createdAt: new Date(now - 2 * 86400000).toISOString() },
    { id: 'ad-2', title: 'إعلان تجريبي — زيوت وخدمات سيارات', photo: null, link: null,
      expiresAt: new Date(now + 21 * 86400000).toISOString(),
      createdAt: new Date(now - 86400000).toISOString() }
  ];
}

/* بيانات تجريبية — أسماء عامة، ما طرمبات حقيقية */
function seedDB() {
  const now = Date.now();
  const mins = (m) => new Date(now - m * 60000).toISOString();
  return {
    users: [
      { id: 'u-admin', name: 'عبد العزيز (الأدمن)', email: 'admin@daleeli.demo', password: 'admin123', role: 'admin' },
      { id: 'u-owner-1', name: 'أحمد محمد', email: 'owner1@daleeli.demo', password: 'owner123', role: 'owner' },
      { id: 'u-owner-2', name: 'سارة خالد', email: 'owner2@daleeli.demo', password: 'owner123', role: 'owner' },
      { id: 'u-owner-3', name: 'محمد عثمان', email: 'owner3@daleeli.demo', password: 'owner123', role: 'owner' }
    ],
    stations: [
      { id: 'st-1', name: 'طرمبة النور (تجريبية)', neighborhood: 'حي النصر', lat: 14.0385, lng: 35.3902, ownerId: 'u-owner-1', photo: null, featured: true, featuredUntil: new Date(now + 14 * 86400000).toISOString() },
      { id: 'st-2', name: 'طرمبة السلام (تجريبية)', neighborhood: 'وسط المدينة', lat: 14.0333, lng: 35.3833, ownerId: 'u-owner-1', photo: null, featured: false, featuredUntil: null },
      { id: 'st-3', name: 'طرمبة الجامعة (تجريبية)', neighborhood: 'حي الجامعة', lat: 14.0218, lng: 35.3951, ownerId: 'u-owner-2', photo: null, featured: false, featuredUntil: null },
      { id: 'st-4', name: 'طرمبة المطار (تجريبية)', neighborhood: 'حي المطار', lat: 14.0512, lng: 35.3688, ownerId: 'u-owner-2', photo: null, featured: false, featuredUntil: null },
      { id: 'st-5', name: 'طرمبة ديم النور (تجريبية)', neighborhood: 'ديم النور', lat: 14.0289, lng: 35.3714, ownerId: 'u-owner-3', photo: null, featured: true, featuredUntil: new Date(now + 7 * 86400000).toISOString() },
      { id: 'st-6', name: 'طرمبة الثورة (تجريبية)', neighborhood: 'حي الثورة', lat: 14.0447, lng: 35.4026, ownerId: 'u-owner-3', photo: null, featured: false, featuredUntil: null },
      { id: 'st-7', name: 'طرمبة الصوفي (تجريبية)', neighborhood: 'حي الصوفي', lat: 14.0175, lng: 35.3799, ownerId: 'u-owner-1', photo: null, featured: false, featuredUntil: null },
      { id: 'st-8', name: 'طرمبة الكرامة (تجريبية)', neighborhood: 'حي الكرامة', lat: 14.0419, lng: 35.3597, ownerId: 'u-owner-2', photo: null, featured: false, featuredUntil: null },
      { id: 'st-9', name: 'طرمبة الرياض (تجريبية — قيد المراجعة)', neighborhood: 'حي الرياض', lat: 14.0361, lng: 35.3975, ownerId: 'u-owner-1', photo: null, featured: false, featuredUntil: null, approvalStatus: 'pending', contact: '0900000000' },
      { id: 'st-10', name: 'طرمبة الأندلس (تجريبية — مرفوضة)', neighborhood: 'حي الأندلس', lat: 14.0244, lng: 35.3862, ownerId: 'u-owner-2', photo: null, featured: false, featuredUntil: null, approvalStatus: 'rejected', contact: null }
    ],
    fuelStatus: [
      { stationId: 'st-1', fuel: 'petrol', status: 'available',   updatedAt: mins(12) },
      { stationId: 'st-1', fuel: 'diesel', status: 'available',   updatedAt: mins(12) },
      { stationId: 'st-2', fuel: 'petrol', status: 'crowded',     updatedAt: mins(25) },
      { stationId: 'st-2', fuel: 'diesel', status: 'unavailable', updatedAt: mins(40) },
      { stationId: 'st-3', fuel: 'petrol', status: 'long_queue',  updatedAt: mins(8) },
      { stationId: 'st-3', fuel: 'diesel', status: 'available',   updatedAt: mins(8) },
      { stationId: 'st-4', fuel: 'petrol', status: 'unavailable', updatedAt: mins(95) },
      { stationId: 'st-4', fuel: 'diesel', status: 'crowded',     updatedAt: mins(30) },
      { stationId: 'st-5', fuel: 'petrol', status: 'available',   updatedAt: mins(5) },
      { stationId: 'st-5', fuel: 'diesel', status: 'long_queue',  updatedAt: mins(18) },
      { stationId: 'st-6', fuel: 'petrol', status: 'closed',      updatedAt: mins(180) },
      { stationId: 'st-6', fuel: 'diesel', status: 'closed',      updatedAt: mins(180) },
      { stationId: 'st-7', fuel: 'petrol', status: 'crowded',     updatedAt: mins(15) },
      { stationId: 'st-7', fuel: 'diesel', status: 'available',   updatedAt: mins(15) },
      { stationId: 'st-8', fuel: 'petrol', status: 'available',   updatedAt: mins(22) },
      { stationId: 'st-8', fuel: 'diesel', status: 'unavailable', updatedAt: mins(60) },
      { stationId: 'st-9', fuel: 'petrol', status: 'available',   updatedAt: mins(20) },
      { stationId: 'st-9', fuel: 'diesel', status: 'unavailable', updatedAt: mins(20) },
      { stationId: 'st-10', fuel: 'petrol', status: 'unavailable', updatedAt: mins(240) },
      { stationId: 'st-10', fuel: 'diesel', status: 'unavailable', updatedAt: mins(240) }
    ],
    ads: seedAds(now)
  };
}

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const db = JSON.parse(raw);
      /* ترحيل بيانات قديمة: حقول الصورة والتمييز اتضافت لاحقاً */
      (db.stations || []).forEach((st) => {
        if (!('photo' in st)) st.photo = null;
        if (!('featured' in st)) st.featured = false;
        if (!('featuredUntil' in st)) st.featuredUntil = null;
        /* ترحيل: اعتماد الطرمبة والتواصل اتضافوا لاحقاً.
           الطرمبات القديمة أضافها الأدمن، فهي معتمدة. */
        if (!('approvalStatus' in st)) st.approvalStatus = 'approved';
        if (!('contact' in st)) st.contact = null;
      });
      /* ترحيل: الإعلانات اتضافت لاحقاً */
      if (!Array.isArray(db.ads)) db.ads = seedAds(Date.now());
      return db;
    }
  } catch (e) { /* تخزين غير متاح — نرجع للبذرة */ }
  const db = seedDB();
  db.stations.forEach((st) => {
    if (!('approvalStatus' in st)) st.approvalStatus = 'approved';
    if (!('contact' in st)) st.contact = null;
  });
  /* تواصل تجريبي لطرمبة واحدة عشان يظهر في التفاصيل */
  const demoContact = db.stations.find((st) => st.id === 'st-1');
  if (demoContact) demoContact.contact = '0900000000';
  saveDB(db);
  return db;
}

function saveDB(db) {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* تجاهل */ }
}

function uid(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* صورة مقبولة: data URL من رفع الأدمن، أو رابط http(s)، أو فاضية = افتراضية */
function cleanPhoto(photo) {
  const value = String(photo || '').trim();
  if (!value) return null;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) return value;
  throw new Error('الصورة لازم تكون ملف صورة أو رابط يبدأ بـ http');
}

/* وجهة ضغط الإعلان: رابط http(s)، أو رقم واتساب يتحول لرابط wa.me */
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

/* حالة اعتماد الطرمبة: الأدمن يضيف معتمدة فوراً،
   وتسجيل صاحب الطرمبة ينتظر موافقة الأدمن. */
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

function decorateStation(db, st, order) {
  return {
    ...st,
    _order: order,
    approvalStatus: st.approvalStatus || 'approved',
    contact: st.contact || null,
    photo: st.photo || defaultStationPhoto(st),
    hasCustomPhoto: Boolean(st.photo),
    featuredActive: isFeaturedActive(st),
    fuels: db.fuelStatus
      .filter((f) => f.stationId === st.id)
      .sort((a, b) => a.fuel.localeCompare(b.fuel)),
    lastUpdatedAt: db.fuelStatus
      .filter((f) => f.stationId === st.id)
      .reduce((max, f) => (f.updatedAt > max ? f.updatedAt : max), '')
  };
}

/* ============================================================
   واجهة البيانات — نفس الأسماء الحتستخدم مع Supabase
   ============================================================ */
const DaleeliDB = {

  /* الطرمبات العامة: المعتمدة فقط. غير المعتمدة ما بتظهر للزوار.
     المميزة أولاً، وبعدها ترتيب الإدخال. */
  async getStations() {
    const db = loadDB();
    return db.stations
      .map((st, i) => decorateStation(db, st, i))
      .filter((st) => st.approvalStatus === 'approved')
      .sort((a, b) =>
        (Number(b.featuredActive) - Number(a.featuredActive)) || (a._order - b._order))
      .map(({ _order, ...st }) => st);
  },

  /* كل الطرمبات للأدمن، شاملة قيد المراجعة والمرفوضة */
  async getAllStations(user) {
    if (!user || user.role !== 'admin') throw new Error('كل الطرمبات للأدمن فقط');
    const db = loadDB();
    return db.stations
      .map((st, i) => decorateStation(db, st, i))
      .sort((a, b) => a._order - b._order)
      .map(({ _order, ...st }) => st);
  },

  /* طرمبات صاحب الحساب بكل حالات اعتمادها */
  async getOwnerStations(user) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    const db = loadDB();
    return db.stations
      .map((st, i) => decorateStation(db, st, i))
      .filter((st) => user.role === 'admin' || st.ownerId === user.id)
      .sort((a, b) => a._order - b._order)
      .map(({ _order, ...st }) => st);
  },

  async getStation(id, user) {
    const db = loadDB();
    const index = db.stations.findIndex((s) => s.id === id);
    if (index < 0) return null;
    const st = decorateStation(db, db.stations[index], index);
    const { _order, ...clean } = st;
    if (clean.approvalStatus === 'approved') return clean;
    /* غير المعتمدة يشوفها صاحبها والأدمن بس */
    if (user && (user.role === 'admin' || clean.ownerId === user.id)) return clean;
    return null;
  },

  async getNeighborhoods() {
    const db = loadDB();
    return [...new Set(db.stations
      .filter((s) => (s.approvalStatus || 'approved') === 'approved')
      .map((s) => s.neighborhood))].sort();
  },

  /* تحديث حالة وقود — صاحب الطرمبة لطرمبته فقط، أو الأدمن */
  async updateFuelStatus(user, stationId, fuel, status) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    if (!STATUSES[status]) throw new Error('حالة غير معروفة');
    if (!FUELS[fuel]) throw new Error('نوع وقود غير معروف');
    const db = loadDB();
    const station = db.stations.find((s) => s.id === stationId);
    if (!station) throw new Error('الطرمبة ما موجودة');
    if (user.role !== 'admin' && station.ownerId !== user.id) {
      throw new Error('ما عندك صلاحية تعدّل طرمبة ما حقتك');
    }
    const row = db.fuelStatus.find((f) => f.stationId === stationId && f.fuel === fuel);
    const updatedAt = new Date().toISOString();
    if (row) { row.status = status; row.updatedAt = updatedAt; }
    else db.fuelStatus.push({ stationId, fuel, status, updatedAt });
    saveDB(db);
    return { stationId, fuel, status, updatedAt };
  },

  /* الأدمن فقط */
  async addStation(user, { name, neighborhood, lat, lng, ownerId, petrolStatus, dieselStatus, photo, featured, featuredUntil, contact }) {
    if (!user || user.role !== 'admin') throw new Error('الإضافة للأدمن فقط');
    const db = loadDB();
    const fields = validateStationFields({ name, neighborhood, lat, lng });
    const station = {
      id: uid('st'), ...fields, ownerId,
      /* إضافة الأدمن معتمدة فوراً */
      approvalStatus: 'approved',
      contact: cleanContact(contact),
      photo: cleanPhoto(photo),
      featured: Boolean(featured),
      featuredUntil: featured && featuredUntil ? new Date(featuredUntil).toISOString() : null
    };
    db.stations.push(station);
    const updatedAt = new Date().toISOString();
    db.fuelStatus.push(
      { stationId: station.id, fuel: 'petrol', status: petrolStatus || 'unavailable', updatedAt },
      { stationId: station.id, fuel: 'diesel', status: dieselStatus || 'unavailable', updatedAt }
    );
    saveDB(db);
    return station;
  },

  /* صاحب الطرمبة يسجل طرمبته بنفسه: بتنتظر موافقة الأدمن
     وما بتظهر للعامة قبل الاعتماد. */
  async registerStation(user, { name, neighborhood, lat, lng, petrolStatus, dieselStatus, photo, contact }) {
    if (!user || user.role !== 'owner') throw new Error('تسجيل الطرمبة لأصحاب الطرمبات فقط');
    const fields = validateStationFields({ name, neighborhood, lat, lng });
    const db = loadDB();
    const station = {
      id: uid('st'), ...fields, ownerId: user.id,
      approvalStatus: 'pending',
      contact: cleanContact(contact),
      photo: cleanPhoto(photo),
      featured: false, featuredUntil: null
    };
    db.stations.push(station);
    const updatedAt = new Date().toISOString();
    db.fuelStatus.push(
      { stationId: station.id, fuel: 'petrol', status: petrolStatus || 'unavailable', updatedAt },
      { stationId: station.id, fuel: 'diesel', status: dieselStatus || 'unavailable', updatedAt }
    );
    saveDB(db);
    return station;
  },

  /* تعديل طرمبة: صاحبها لطرمبته، أو الأدمن لأي طرمبة.
     تعديل المرفوضة بيرجعها قيد المراجعة. التمييز للأدمن فقط. */
  async updateStation(user, stationId, { name, neighborhood, lat, lng, photo, contact }) {
    if (!user) throw new Error('لازم تسجل دخول أول');
    const db = loadDB();
    const station = db.stations.find((s) => s.id === stationId);
    if (!station) throw new Error('الطرمبة ما موجودة');
    if (user.role !== 'admin' && station.ownerId !== user.id) {
      throw new Error('ما عندك صلاحية تعدّل طرمبة ما حقتك');
    }
    Object.assign(station, validateStationFields({ name, neighborhood, lat, lng }));
    if (photo !== undefined) station.photo = cleanPhoto(photo);
    if (contact !== undefined) station.contact = cleanContact(contact);
    if (user.role !== 'admin' && station.approvalStatus === 'rejected') {
      station.approvalStatus = 'pending';
    }
    saveDB(db);
    return station;
  },

  /* الأدمن يوافق أو يرفض تسجيل طرمبة */
  async setStationApproval(user, stationId, approvalStatus) {
    if (!user || user.role !== 'admin') throw new Error('الاعتماد للأدمن فقط');
    if (!APPROVAL_STATUSES[approvalStatus]) throw new Error('حالة اعتماد غير معروفة');
    const db = loadDB();
    const station = db.stations.find((s) => s.id === stationId);
    if (!station) throw new Error('الطرمبة ما موجودة');
    station.approvalStatus = approvalStatus;
    saveDB(db);
    return station;
  },

  /* نشاط آخر تحديثات الوقود للأدمن (من الحالة الحالية، بلا سجل تاريخي) */
  async getActivity(user, limit) {
    if (!user || user.role !== 'admin') throw new Error('النشاط للأدمن فقط');
    const db = loadDB();
    const stationById = Object.fromEntries(db.stations.map((s) => [s.id, s]));
    const userById = Object.fromEntries(db.users.map((u) => [u.id, u]));
    return db.fuelStatus
      .slice()
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, limit || 12)
      .map((f) => ({
        ...f,
        stationName: stationById[f.stationId] ? stationById[f.stationId].name : 'طرمبة محذوفة',
        ownerName: stationById[f.stationId] && userById[stationById[f.stationId].ownerId]
          ? userById[stationById[f.stationId].ownerId].name : 'بدون صاحب'
      }));
  },

  /* الأدمن فقط: صورة الطرمبة والتمييز الإعلاني (مكان قابل للبيع) */
  async updateStationMarketing(user, stationId, { photo, featured, featuredUntil }) {
    if (!user || user.role !== 'admin') throw new Error('الصورة والتمييز للأدمن فقط');
    const db = loadDB();
    const station = db.stations.find((s) => s.id === stationId);
    if (!station) throw new Error('الطرمبة ما موجودة');
    if (photo !== undefined) station.photo = cleanPhoto(photo);
    if (featured !== undefined) station.featured = Boolean(featured);
    station.featuredUntil = station.featured && featuredUntil
      ? new Date(featuredUntil).toISOString()
      : null;
    saveDB(db);
    return station;
  },

  async deleteStation(user, stationId) {
    if (!user || user.role !== 'admin') throw new Error('الحذف للأدمن فقط');
    const db = loadDB();
    db.stations = db.stations.filter((s) => s.id !== stationId);
    db.fuelStatus = db.fuelStatus.filter((f) => f.stationId !== stationId);
    saveDB(db);
  },

  /* ---------- إعلانات البانر ---------- */

  /* الإعلانات النشطة بس، الأحدث أولاً — المنتهي بيختفي براه.
     photo دايماً موجودة: صورة الأدمن أو الافتراضية المولّدة. */
  async getAds() {
    const db = loadDB();
    return (db.ads || [])
      .filter(isAdActive)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((ad) => ({ ...ad, photo: ad.photo || defaultAdPhoto(ad), active: true }));
  },

  /* كل الإعلانات للأدمن، شاملة المنتهية مع علامة active */
  async getAllAds() {
    const db = loadDB();
    return (db.ads || [])
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((ad) => ({ ...ad, photo: ad.photo || defaultAdPhoto(ad), active: isAdActive(ad) }));
  },

  /* الأدمن فقط */
  async addAd(user, { title, photo, link, expiresAt }) {
    if (!user || user.role !== 'admin') throw new Error('إضافة الإعلانات للأدمن فقط');
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('عنوان الإعلان مطلوب');
    const db = loadDB();
    if (!Array.isArray(db.ads)) db.ads = [];
    const ad = {
      id: uid('ad'),
      title: cleanTitle,
      photo: cleanPhoto(photo),
      link: cleanAdLink(link),
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      createdAt: new Date().toISOString()
    };
    if (ad.expiresAt && !isFinite(new Date(ad.expiresAt).getTime())) {
      throw new Error('تاريخ الانتهاء ما صحيح');
    }
    db.ads.push(ad);
    saveDB(db);
    return ad;
  },

  async deleteAd(user, adId) {
    if (!user || user.role !== 'admin') throw new Error('حذف الإعلانات للأدمن فقط');
    const db = loadDB();
    db.ads = (db.ads || []).filter((a) => a.id !== adId);
    saveDB(db);
  },

  async getOwners() {
    const db = loadDB();
    return db.users
      .filter((u) => u.role === 'owner')
      .map(({ password, ...safe }) => safe);
  },

  async addOwner(user, { name, email, password }) {
    if (!user || user.role !== 'admin') throw new Error('إنشاء الحسابات للأدمن فقط');
    const db = loadDB();
    const cleanEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === cleanEmail)) throw new Error('البريد ده مسجل قبل كده');
    const owner = { id: uid('u-owner'), name: name.trim(), email: cleanEmail, password, role: 'owner' };
    db.users.push(owner);
    saveDB(db);
    const { password: _pw, ...safe } = owner;
    return safe;
  },

  /* دخول تجريبي — الحقيقي حيكون Supabase Auth */
  async login(email, password) {
    const db = loadDB();
    const user = db.users.find(
      (u) => u.email === email.trim().toLowerCase() && u.password === password
    );
    if (!user) throw new Error('البريد أو كلمة المرور ما صحيحة');
    const { password: _pw, ...safe } = user;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(safe)); } catch (e) { /* تجاهل */ }
    return safe;
  },

  logout() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* تجاهل */ }
  },

  currentUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
};

/* وقت نسبي بالعربي: «قبل ١٢ دقيقة» بصيغة بسيطة */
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
