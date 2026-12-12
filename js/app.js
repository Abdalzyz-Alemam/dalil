/* ============================================================
   دليلي — منطق التطبيق (Vanilla JS)
   عروض: #/ الرئيسية · #/map الخريطة · #/stations الطرمبات
         #/about عن دليلي · #/station/:id التفاصيل
         #/login الدخول (مخفي، رابط منفصل) · #/owner · #/admin
   ============================================================ */
'use strict';

const $ = (sel) => document.querySelector(sel);

let allStations = [];
let allAds = [];
let currentUser = null; /* بتتعبى من restoreSession عند البدء */

/* ---------- أدوات عرض ---------- */
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.hidden = true; }, 3200);
}

/* حوار تأكيد داخل التطبيق بدل confirm المتصفح */
function confirmDialog(text, yesLabel) {
  return new Promise((resolve) => {
    const backdrop = $('#confirmBackdrop');
    $('#confirmText').textContent = text;
    const yes = $('#confirmYes');
    const no = $('#confirmNo');
    yes.textContent = yesLabel || 'نعم، أكّد';
    backdrop.hidden = false;
    const done = (value) => {
      backdrop.hidden = true;
      yes.onclick = null; no.onclick = null; backdrop.onclick = null;
      resolve(value);
    };
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
    backdrop.onclick = (e) => { if (e.target === backdrop) done(false); };
    no.focus();
  });
}

function approvalBadge(st) {
  if (!st.approvalStatus || st.approvalStatus === 'approved') return '';
  return `<span class="badge approval-badge badge-${st.approvalStatus}">${APPROVAL_STATUSES[st.approvalStatus]}</span>`;
}

function badge(status) {
  return `<span class="badge badge-${status}">${STATUSES[status].label}</span>`;
}

function fuelRowsHTML(station) {
  return station.fuels.map((f) => `
    <div class="fuel-row">
      <span class="fuel-name">${FUELS[f.fuel]}</span>
      ${badge(f.status)}
      <span class="fuel-updated">آخر تحديث: ${timeAgo(f.updatedAt)}</span>
    </div>`).join('');
}

function directionsURL(station) {
  return `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}`;
}

/* صورة الطرمبة مع شارة «مميزة» عند الحاجة.
   onerror يرجع للصورة الافتراضية لو رابط الصورة انكسر. */
function stationPhotoHTML(st, extraClass) {
  const fallback = defaultStationPhoto(st);
  return `
    <div class="station-photo ${extraClass || ''}">
      <img src="${escapeHTML(st.photo)}" alt="صورة ${escapeHTML(st.name)}"
        loading="lazy" onerror="this.onerror=null;this.src='${fallback}'">
      ${st.featuredActive ? '<span class="featured-badge">مميزة</span>' : ''}
    </div>`;
}

/* قراءة صورة مرفوعة وتصغيرها قبل الرفع لـ Supabase Storage */
function fileToPhotoDataURL(file) {
  return new Promise((resolve, reject) => {
    if (!file) { resolve(''); return; }
    if (!file.type.startsWith('image/')) { reject(new Error('الملف المختار ما صورة')); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ما قدرنا نقرأ الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        if (scale === 1 && file.size < 350000) { resolve(reader.result); return; }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- الترويسة ---------- */
function renderHeader() {
  const box = $('#headerUser');
  if (!currentUser) {
    /* الدخول مخفي عن الزوار: الوصول برابط منفصل #/login فقط */
    box.innerHTML = '';
    return;
  }
  const panel = currentUser.role === 'admin' ? '#/admin' : '#/owner';
  const panelLabel = currentUser.role === 'admin' ? 'لوحة الأدمن' : 'لوحتي';
  box.innerHTML = `
    <span class="header-user">
      <a class="btn btn-quiet btn-sm" href="${panel}">${panelLabel}</a>
      <button id="logoutBtn" class="btn btn-quiet btn-sm" type="button">خروج</button>
    </span>`;
  $('#logoutBtn').addEventListener('click', async () => {
    await DaleeliDB.logout();
    currentUser = null;
    renderHeader();
    toast('تم تسجيل الخروج');
    location.hash = '#/';
  });
}

/* ---------- بانر الإعلانات المنزلق ----------
   أول شريحة دائماً «مكان إعلانك هنا» بزر حجز واتساب،
   وبعدها الإعلانات النشطة. تبديل تلقائي هادئ، يقف عند
   اللمس/التمرير/التركيز، وما بيشتغل مع prefers-reduced-motion. */
const AD_BOOKING_URL = 'https://wa.me/249903670585?text=' +
  encodeURIComponent('سلام، عايز أحجز مساحة إعلانية في تطبيق دليلي');

const adCarousel = { index: 0, timer: null, paused: false };

function adSlidesHTML() {
  const booking = `
    <div class="ad-slide ad-slide-booking" role="group" aria-roledescription="شريحة" aria-label="مكان إعلانك هنا">
      <div class="ad-booking-text">
        <p class="ad-booking-kicker">إعلانات دليلي</p>
        <h2>مكان إعلانك هنا</h2>
        <p>مساحة أسبوعية أو شهرية قدام أهل القضارف البيدوروا على الوقود كل يوم.</p>
        <a class="btn btn-accent" href="${AD_BOOKING_URL}" target="_blank" rel="noopener">احجز مساحتك</a>
      </div>
      <div class="ad-booking-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v3l4 1 2 5h2l-1.8-4.6L21 18V5L7 9H3z"/><path d="M21 5v13"/></svg>
      </div>
    </div>`;
  const ads = allAds.map((ad) => {
    const inner = `
      <img src="${escapeHTML(ad.photo)}" alt="${escapeHTML(ad.title)}" loading="lazy"
        onerror="this.onerror=null;this.src='${defaultAdPhoto(ad)}'">
      <span class="ad-badge">إعلان</span>
      <span class="ad-title">${escapeHTML(ad.title)}</span>`;
    return ad.link
      ? `<a class="ad-slide" href="${escapeHTML(ad.link)}" target="_blank" rel="noopener sponsored"
           role="group" aria-roledescription="شريحة" aria-label="${escapeHTML(ad.title)}">${inner}</a>`
      : `<div class="ad-slide" role="group" aria-roledescription="شريحة"
           aria-label="${escapeHTML(ad.title)}">${inner}</div>`;
  }).join('');
  return booking + ads;
}

function adSlideCount() {
  return 1 + allAds.length;
}

function goToAdSlide(index) {
  const count = adSlideCount();
  adCarousel.index = ((index % count) + count) % count;
  const track = $('#adTrack');
  if (track) {
    /* RTL: الشرائح بتفيض لليسار، فالتحريك لليمين بيظهر الشريحة الجاية */
    track.style.transform = `translateX(${adCarousel.index * 100}%)`;
  }
  document.querySelectorAll('#adDots .ad-dot').forEach((dot, i) => {
    const active = i === adCarousel.index;
    dot.classList.toggle('is-active', active);
    dot.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function stopAdAutoplay() {
  if (adCarousel.timer) { clearInterval(adCarousel.timer); adCarousel.timer = null; }
}

function startAdAutoplay() {
  stopAdAutoplay();
  if (adCarousel.paused || adSlideCount() < 2) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.hidden) return;
  adCarousel.timer = setInterval(() => goToAdSlide(adCarousel.index + 1), 5000);
}

function renderAds() {
  const banner = $('#adBanner');
  if (!banner) return;
  $('#adTrack').innerHTML = adSlidesHTML();
  $('#adDots').innerHTML = Array.from({ length: adSlideCount() }, (_, i) =>
    `<button type="button" class="ad-dot" role="tab" data-ad-slide="${i}"
       aria-label="شريحة ${i + 1}" aria-selected="${i === 0}"></button>`).join('');
  $('#adDots').querySelectorAll('.ad-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      goToAdSlide(Number(dot.dataset.adSlide));
      startAdAutoplay();
    });
  });
  goToAdSlide(Math.min(adCarousel.index, adSlideCount() - 1));
  startAdAutoplay();
}

function initAdCarousel() {
  const banner = $('#adBanner');
  if (!banner) return;
  const pause = () => { adCarousel.paused = true; stopAdAutoplay(); };
  const resume = () => { adCarousel.paused = false; startAdAutoplay(); };
  banner.addEventListener('mouseenter', pause);
  banner.addEventListener('mouseleave', resume);
  banner.addEventListener('focusin', pause);
  banner.addEventListener('focusout', resume);
  let touchX = null;
  banner.addEventListener('touchstart', (e) => {
    pause();
    touchX = e.changedTouches[0].clientX;
  }, { passive: true });
  banner.addEventListener('touchend', (e) => {
    if (touchX !== null) {
      const dx = e.changedTouches[0].clientX - touchX;
      /* سحب لليمين = الشريحة الجاية في RTL، ولليسار = القبلها */
      if (dx > 40) goToAdSlide(adCarousel.index + 1);
      else if (dx < -40) goToAdSlide(adCarousel.index - 1);
      touchX = null;
    }
    resume();
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAdAutoplay();
    else startAdAutoplay();
  });
}

async function refreshAds() {
  allAds = await DaleeliDB.getAds();
  renderAds();
}

/* ---------- الرئيسية ---------- */
function filteredStations() {
  const q = $('#searchInput').value.trim();
  const hood = $('#neighborhoodFilter').value;
  const fuel = $('#fuelFilter').value;
  const status = $('#statusFilter').value;
  const list = allStations.filter((st) => {
    if (q && !st.name.includes(q) && !st.neighborhood.includes(q)) return false;
    if (hood && st.neighborhood !== hood) return false;
    if (fuel && status) {
      return st.fuels.some((f) => f.fuel === fuel && f.status === status);
    }
    if (fuel) return st.fuels.some((f) => f.fuel === fuel);
    if (status) return st.fuels.some((f) => f.status === status);
    return true;
  });
  const sort = $('#sortSelect') ? $('#sortSelect').value : 'featured';
  const byRecent = (a, b) => new Date(b.lastUpdatedAt || 0) - new Date(a.lastUpdatedAt || 0);
  if (sort === 'recent') list.sort(byRecent);
  else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  else if (sort === 'available') {
    list.sort((a, b) =>
      Number(b.fuels.some((f) => f.status === 'available')) -
      Number(a.fuels.some((f) => f.status === 'available')) || byRecent(a, b));
  }
  return list;
}

function stationCardHTML(st, featured) {
  return `
    <article class="station-card card${featured ? ' is-featured' : ''}">
      ${stationPhotoHTML(st, featured ? 'photo-featured' : '')}
      <div class="station-body">
      <div class="station-head">
        <div>
          <h3 class="station-name">${escapeHTML(st.name)}</h3>
          <div class="station-meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/></svg><span>${escapeHTML(st.neighborhood)} — القضارف</span></div>
        </div>
        ${badge(DaleeliMap.overallStatus(st))}
      </div>
      <div class="fuel-rows">${fuelRowsHTML(st)}</div>
      <div class="station-actions">
        <a class="btn btn-primary" href="#/station/${st.id}">التفاصيل</a>
        <a class="btn btn-outline" href="${directionsURL(st)}" target="_blank" rel="noopener">الاتجاهات</a>
      </div>
      </div>
    </article>`;
}

function renderStations() {
  const list = filteredStations();
  $('#resultsHeading').textContent = `${list.length} طرمبة في القضارف`;
  $('#emptyState').hidden = list.length > 0;
  $('#stationList').innerHTML = list.map((st) => stationCardHTML(st, st.featuredActive)).join('');
}

function renderHome() {
  const recent = allStations.slice()
    .sort((a, b) => new Date(b.lastUpdatedAt || 0) - new Date(a.lastUpdatedAt || 0))
    .slice(0, 4);
  $('#homeRecent').innerHTML = recent.map((st) => stationCardHTML(st, st.featuredActive)).join('');
  const featured = allStations.filter((st) => st.featuredActive);
  $('#featuredSection').hidden = featured.length === 0;
  $('#homeFeatured').innerHTML = featured.map((st) => stationCardHTML(st, true)).join('');
  const available = allStations.filter((st) =>
    !st.featuredActive && st.fuels.some((f) => f.status === 'available'));
  $('#homeAvailable').innerHTML = available.map((st) => stationCardHTML(st)).join('');
  $('#homeEmpty').hidden = available.length > 0;
}

function renderHeroStats() {
  const count = (status) =>
    allStations.filter((st) => st.fuels.some((f) => f.status === status)).length;
  $('#heroStats').innerHTML = `
    <span class="home-stat"><span class="dot dot-available"></span><span class="num">${count('available')}</span><span class="lbl">فيها وقود متوفر</span></span>
    <span class="home-stat"><span class="dot dot-crowded"></span><span class="num">${count('crowded') + count('long_queue')}</span><span class="lbl">زحمة أو صف طويل</span></span>
    <span class="home-stat"><span class="dot dot-total"></span><span class="num">${allStations.length}</span><span class="lbl">طرمبة مسجلة</span></span>`;
}

async function refreshStations() {
  allStations = await DaleeliDB.getStations();
  const hoods = await DaleeliDB.getNeighborhoods();
  const select = $('#neighborhoodFilter');
  const current = select.value;
  select.innerHTML = '<option value="">كل الأحياء</option>' +
    hoods.map((h) => `<option value="${escapeHTML(h)}">${escapeHTML(h)}</option>`).join('');
  select.value = current;
  $('#neighborhoodList').innerHTML =
    hoods.map((h) => `<option value="${escapeHTML(h)}">`).join('');
  renderHeroStats();
  renderHome();
  renderStations();
  renderMapList();
  DaleeliMap.renderStations(allStations);
}

function renderMapList() {
  const box = $('#mapStationList');
  if (!box) return;
  box.innerHTML = allStations.map((st) => stationCardHTML(st, st.featuredActive)).join('');
  $('#mapEmpty').hidden = allStations.length > 0;
}

function setMapMode(mode) {
  const isMap = mode === 'map';
  $('#mapWrap').hidden = !isMap;
  $('#mapStationList').hidden = isMap;
  $('#mapModeBtn').classList.toggle('is-active', isMap);
  $('#listModeBtn').classList.toggle('is-active', !isMap);
  $('#mapModeBtn').setAttribute('aria-pressed', String(isMap));
  $('#listModeBtn').setAttribute('aria-pressed', String(!isMap));
  if (isMap) DaleeliMap.renderStations(allStations);
}

/* ---------- تفاصيل طرمبة ---------- */
async function renderStationDetails(id) {
  const st = await DaleeliDB.getStation(id, currentUser);
  const box = $('#stationDetails');
  if (!st) {
    box.innerHTML = '<div class="card details-card"><p>الطرمبة دي ما موجودة.</p></div>';
    return;
  }
  box.innerHTML = `
    <article class="card details-card">
      ${stationPhotoHTML(st, 'photo-details')}
      <div class="station-head">
        <div>
          <h1 class="station-name" style="font-size:1.5rem">${escapeHTML(st.name)}</h1>
          <div class="station-meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/></svg><span>${escapeHTML(st.neighborhood)} — القضارف</span></div>
        </div>
        ${badge(DaleeliMap.overallStatus(st))}
      </div>
      ${approvalBadge(st)}
      <div class="fuel-rows">${fuelRowsHTML(st)}</div>
      ${st.contact ? `<div class="contact-row"><span>للتواصل مع الطرمبة:</span>
        <a class="btn btn-outline btn-sm" href="tel:${escapeHTML(st.contact.replace(/[^\d+]/g, ''))}"><span dir="ltr">${escapeHTML(st.contact)}</span></a>
        <a class="btn btn-outline btn-sm" href="https://wa.me/${escapeHTML(st.contact.replace(/[^\d]/g, ''))}" target="_blank" rel="noopener">واتساب</a></div>` : ''}
      <div id="detailsMap" aria-label="موقع الطرمبة على الخريطة"></div>
      <div class="station-actions">
        <a class="btn btn-accent" href="${directionsURL(st)}" target="_blank" rel="noopener">الاتجاهات للطرمبة</a>
        <a class="btn btn-outline" href="#/stations">كل الطرمبات</a>
      </div>
    </article>`;
  DaleeliMap.initDetails(st);
}

/* ---------- تسجيل الدخول ---------- */
async function handleLogin(e) {
  e.preventDefault();
  const err = $('#loginError');
  err.hidden = true;
  try {
    currentUser = await DaleeliDB.login($('#loginEmail').value, $('#loginPassword').value);
    renderHeader();
    toast(`أهلاً ${currentUser.name}`);
    location.hash = currentUser.role === 'admin' ? '#/admin' : '#/owner';
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
}

async function handleSignup(e) {
  e.preventDefault();
  const err = $('#signupError');
  err.hidden = true;
  try {
    const result = await DaleeliDB.signup(
      $('#signupName').value, $('#signupEmail').value, $('#signupPassword').value
    );
    if (result.needsConfirmation) {
      toast('تم إنشاء حسابك. أكّد بريدك من رسالة التأكيد، وبعدين سجل دخول.');
      $('#signupForm').reset();
      $('#loginForm').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    currentUser = result.user;
    renderHeader();
    toast(`أهلاً ${currentUser.name}، سجّل طرمبتك وحتنتظر موافقة الأدمن`);
    await refreshStations().catch(() => {});
    location.hash = currentUser.role === 'admin' ? '#/admin' : '#/owner';
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
}

/* ---------- لوحة صاحب الطرمبة ---------- */
async function renderOwner() {
  if (!currentUser) { location.hash = '#/login'; return; }
  const mine = await DaleeliDB.getOwnerStations(currentUser);
  const count = (status) => mine.filter((st) => st.approvalStatus === status).length;
  $('#ownerSummary').innerHTML = `
    <div class="card stat-card"><div class="stat-num">${mine.length}</div><div class="stat-label">طرمبة عندك</div></div>
    <div class="card stat-card"><div class="stat-num">${count('approved')}</div><div class="stat-label">معتمدة وتظهر للزوار</div></div>
    <div class="card stat-card"><div class="stat-num">${count('pending')}</div><div class="stat-label">قيد مراجعة الأدمن</div></div>
    <div class="card stat-card"><div class="stat-num">${count('rejected')}</div><div class="stat-label">مرفوضة</div></div>`;
  const statusOptions = Object.keys(STATUSES)
    .map((x) => `<option value="${x}">${STATUSES[x].label}</option>`).join('');
  $('#ownPetrolStatus').innerHTML = statusOptions;
  $('#ownDieselStatus').innerHTML = statusOptions;

  const box = $('#ownerStations');
  if (!mine.length) {
    box.innerHTML = '<div class="card owner-card"><p>ما عندك طرمبات مرتبطة بحسابك لسه. سجّل طرمبتك من النموذج تحت، وحتنتظر موافقة الأدمن قبل ما تظهر للزوار.</p></div>';
  } else {
    box.innerHTML = mine.map((st) => `
    <article class="card owner-card" data-station="${st.id}">
      ${stationPhotoHTML(st, 'photo-owner')}
      <div class="station-head">
        <div>
          <h2 class="station-name">${escapeHTML(st.name)}</h2>
          <div class="station-meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/></svg><span>${escapeHTML(st.neighborhood)} — القضارف</span></div>
        </div>
        <span>${approvalBadge(st)} ${badge(DaleeliMap.overallStatus(st))}</span>
      </div>
      ${st.approvalStatus === 'pending' ? '<p class="muted">الطرمبة دي قيد مراجعة الأدمن، ما بتظهر للزوار لسه. تقدر تحدّث حالتها من هسع.</p>' : ''}
      ${st.approvalStatus === 'rejected' ? '<p class="muted">الطلب اترفض. عدّل بيانات الطرمبة وأرسلها تاني للمراجعة.</p>' : ''}
      ${st.fuels.map((f) => `
        <div class="status-picker">
          <h3>حالة ${FUELS[f.fuel]} <span class="fuel-updated">(آخر تحديث: ${timeAgo(f.updatedAt)})</span></h3>
          <div class="status-options" role="group" aria-label="حالة ${FUELS[f.fuel]}">
            ${Object.keys(STATUSES).map((x) => `
              <button type="button" class="status-option ${x === f.status ? 'is-selected' : ''}"
                data-station="${st.id}" data-fuel="${f.fuel}" data-status="${x}">
                ${STATUSES[x].label}
              </button>`).join('')}
          </div>
        </div>`).join('')}
      <div class="owner-actions">
        <button class="btn btn-outline btn-sm" type="button" data-edit-station="${st.id}">تعديل بيانات الطرمبة</button>
        ${st.approvalStatus === 'approved' ? `<a class="btn btn-outline btn-sm" href="#/station/${st.id}">عرضها في الدليل</a>` : ''}
      </div>
    </article>`).join('');
  }

  box.querySelectorAll('.status-option').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await DaleeliDB.updateFuelStatus(
          currentUser, btn.dataset.station, btn.dataset.fuel, btn.dataset.status
        );
        toast('تم تأكيد الحالة، ظهرت للناس مع وقت التحديث');
        await refreshStations();
        renderOwner();
      } catch (ex) {
        toast(ex.message);
        btn.disabled = false;
      }
    });
  });
  box.querySelectorAll('[data-edit-station]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = mine.find((x) => x.id === btn.dataset.editStation);
      if (!st) return;
      $('#ownStationId').value = st.id;
      $('#ownName').value = st.name;
      $('#ownNeighborhood').value = st.neighborhood;
      $('#ownContact').value = st.contact || '';
      $('#ownLat').value = st.lat;
      $('#ownLng').value = st.lng;
      $('#ownerFormTitle').textContent = 'تعديل بيانات الطرمبة';
      $('#ownerFormNote').textContent = st.approvalStatus === 'rejected'
        ? 'حفظ التعديل بيرجع الطرمبة قيد مراجعة الأدمن.'
        : 'عدّل الاسم أو الحي أو الموقع أو التواصل، واحفظ.';
      $('#ownInitialFuels').hidden = true;
      $('#ownSubmitBtn').textContent = 'حفظ التعديل';
      $('#ownCancelBtn').hidden = false;
      $('#ownerStationForm').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function resetOwnerForm() {
  const form = $('#ownerStationForm');
  form.reset();
  $('#ownStationId').value = '';
  $('#ownerFormTitle').textContent = 'تسجيل طرمبة جديدة';
  $('#ownerFormNote').textContent = 'الطرمبة الجديدة بتنتظر موافقة الأدمن، وما بتظهر للزوار قبل الاعتماد.';
  $('#ownInitialFuels').hidden = false;
  $('#ownSubmitBtn').textContent = 'إرسال للمراجعة';
  $('#ownCancelBtn').hidden = true;
  $('#ownPickWrap').hidden = true;
  $('#ownerFormError').hidden = true;
}

async function handleOwnerStation(e) {
  e.preventDefault();
  const err = $('#ownerFormError');
  err.hidden = true;
  try {
    const uploaded = await fileToPhotoDataURL($('#ownPhotoFile').files[0]);
    const fields = {
      name: $('#ownName').value,
      neighborhood: $('#ownNeighborhood').value,
      lat: $('#ownLat').value,
      lng: $('#ownLng').value,
      contact: $('#ownContact').value
    };
    const editingId = $('#ownStationId').value;
    if (editingId) {
      const mine = await DaleeliDB.getOwnerStations(currentUser);
      const before = mine.find((x) => x.id === editingId);
      await DaleeliDB.updateStation(currentUser, editingId, {
        ...fields,
        photo: uploaded || undefined,
        approvalStatus: before && before.approvalStatus === 'rejected' ? 'pending' : undefined
      });
      toast('تم حفظ تعديل الطرمبة');
    } else {
      const st = await DaleeliDB.registerStation(currentUser, {
        ...fields,
        petrolStatus: $('#ownPetrolStatus').value,
        dieselStatus: $('#ownDieselStatus').value,
        photo: uploaded
      });
      toast(`تم إرسال «${st.name}» للمراجعة، حتظهر بعد موافقة الأدمن`);
    }
    resetOwnerForm();
    await refreshStations();
    renderOwner();
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
}

/* ---------- لوحة الأدمن ---------- */
async function renderAdmin() {
  if (!currentUser || currentUser.role !== 'admin') { location.hash = '#/login'; return; }
  const owners = await DaleeliDB.getOwners();
  const ads = await DaleeliDB.getAllAds();
  const everyStation = await DaleeliDB.getAllStations(currentUser);
  const pending = everyStation.filter((st) => st.approvalStatus === 'pending');
  const activity = await DaleeliDB.getActivity(currentUser, 12);
  const available = allStations.filter((st) => st.fuels.some((f) => f.status === 'available')).length;

  $('#adminStats').innerHTML = `
    <div class="card stat-card"><div class="stat-num">${allStations.length}</div><div class="stat-label">طرمبة مسجلة</div></div>
    <div class="card stat-card"><div class="stat-num">${available}</div><div class="stat-label">فيها وقود متوفر</div></div>
    <div class="card stat-card"><div class="stat-num">${owners.length}</div><div class="stat-label">صاحب طرمبة</div></div>
    <div class="card stat-card"><div class="stat-num">${allStations.filter((s) => s.featuredActive).length}</div><div class="stat-label">طرمبة مميزة (إعلان)</div></div>
    <div class="card stat-card"><div class="stat-num">${ads.filter((a) => a.active).length}</div><div class="stat-label">إعلان بانر شغال</div></div>
    <div class="card stat-card"><div class="stat-num">${new Set(allStations.map((s) => s.neighborhood)).size}</div><div class="stat-label">حي مغطى</div></div>
    <div class="card stat-card"><div class="stat-num">${pending.length}</div><div class="stat-label">طلب تسجيل ينتظر موافقتك</div></div>
    <div class="card stat-card"><div class="stat-num">${allStations.filter((st) => st.fuels.some((f) => f.status === 'closed')).length}</div><div class="stat-label">طرمبة مغلقة هسع</div></div>`;

  $('#stOwner').innerHTML = owners
    .map((o) => `<option value="${o.id}">${escapeHTML(o.name)} (${escapeHTML(o.email)})</option>`)
    .join('') || '<option value="">— أنشئ حساب صاحب أول —</option>';

  const statusOptions = Object.keys(STATUSES)
    .map((s) => `<option value="${s}">${STATUSES[s].label}</option>`).join('');
  $('#stPetrolStatus').innerHTML = statusOptions;
  $('#stDieselStatus').innerHTML = statusOptions;

  const mkSelect = $('#mkStation');
  const mkCurrent = mkSelect.value;
  mkSelect.innerHTML = allStations
    .map((st) => `<option value="${st.id}">${escapeHTML(st.name)}${st.featuredActive ? ' — مميزة' : ''}</option>`)
    .join('');
  if (allStations.some((st) => st.id === mkCurrent)) mkSelect.value = mkCurrent;
  syncMarketingForm();

  const ownerNameOf = (id) => {
    const o = owners.find((x) => x.id === id);
    return o ? o.name : 'بدون صاحب';
  };
  $('#adminPending').innerHTML = pending.map((st) => `
    <div class="admin-station">
      <img class="admin-thumb" src="${escapeHTML(st.photo)}" alt="" loading="lazy"
        onerror="this.onerror=null;this.src='${defaultStationPhoto(st)}'">
      <div class="admin-station-info">
        <strong>${escapeHTML(st.name)}</strong> ${approvalBadge(st)}
        <small>${escapeHTML(st.neighborhood)} · الصاحب: ${escapeHTML(ownerNameOf(st.ownerId))}${st.contact ? ' · ' + escapeHTML(st.contact) : ''}</small>
        <small>${st.fuels.map((f) => FUELS[f.fuel] + ': ' + STATUSES[f.status].label).join(' · ')}</small>
      </div>
      <button class="btn btn-primary btn-sm" type="button" data-approve="${st.id}">موافقة ونشر</button>
      <button class="btn btn-danger btn-sm" type="button" data-reject="${st.id}">رفض</button>
    </div>`).join('') || '<p class="muted">ما في طلبات معلقة. أي طرمبة يسجلها صاحبها حتظهر هنا لموافقتك.</p>';

  $('#adminPending').querySelectorAll('[data-approve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await DaleeliDB.setStationApproval(currentUser, btn.dataset.approve, 'approved');
        toast('تمت الموافقة، الطرمبة ظهرت في الدليل');
        await refreshStations();
        renderAdmin();
      } catch (ex) { toast(ex.message); }
    });
  });
  $('#adminPending').querySelectorAll('[data-reject]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const st = pending.find((x) => x.id === btn.dataset.reject);
      if (!await confirmDialog(`ترفض تسجيل «${st ? st.name : ''}»؟ صاحبها يقدر يعدّل ويرسل تاني.`, 'نعم، ارفض')) return;
      try {
        await DaleeliDB.setStationApproval(currentUser, btn.dataset.reject, 'rejected');
        toast('تم رفض الطلب');
        await refreshStations();
        renderAdmin();
      } catch (ex) { toast(ex.message); }
    });
  });

  $('#adminActivity').innerHTML = activity.map((a) => `
    <div class="activity-row">
      <strong>${escapeHTML(a.stationName)}</strong>
      <span>${FUELS[a.fuel]}</span>
      ${badge(a.status)}
      <span class="muted">أكّدها ${escapeHTML(a.ownerName)}</span>
      <span class="when">${timeAgo(a.updatedAt)}</span>
    </div>`).join('') || '<p class="muted">ما في تحديثات لسه.</p>';

  $('#ownersList').innerHTML = owners.map((o) => {
    const owned = everyStation.filter((st) => st.ownerId === o.id).length;
    return `<li><strong>${escapeHTML(o.name)}</strong> — <span dir="ltr">${escapeHTML(o.email)}</span> · ${owned} طرمبة</li>`;
  }).join('') || '<li>ما في أصحاب طرمبات لسه</li>';

  const ownerName = (id) => {
    const o = owners.find((x) => x.id === id);
    return o ? o.name : 'بدون صاحب';
  };
  $('#adminStations').innerHTML = everyStation.map((st) => `
    <div class="admin-station">
      <img class="admin-thumb" src="${escapeHTML(st.photo)}" alt="" loading="lazy"
        onerror="this.onerror=null;this.src='${defaultStationPhoto(st)}'">
      <div class="admin-station-info">
        <strong>${escapeHTML(st.name)}</strong>${st.featuredActive ? ' <span class="featured-badge featured-badge-inline">مميزة</span>' : ''} ${approvalBadge(st)}
        <small>${escapeHTML(st.neighborhood)} · الصاحب: ${escapeHTML(ownerName(st.ownerId))}</small>
      </div>
      ${st.fuels.map((f) => `<span>${FUELS[f.fuel]}: ${badge(f.status)}</span>`).join('')}
      <a class="btn btn-outline btn-sm" href="#/station/${st.id}">عرض</a>
      <button class="btn btn-danger btn-sm" type="button" data-delete="${st.id}">حذف</button>
    </div>`).join('') || '<p class="muted">ما في طرمبات مسجلة.</p>';

  $('#adminStations').querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const st = everyStation.find((s) => s.id === btn.dataset.delete);
      if (!await confirmDialog(`تحذف «${st ? st.name : ''}» نهائياً؟ ما حتقدر ترجعها.`, 'نعم، احذف')) return;
      try {
        await DaleeliDB.deleteStation(currentUser, btn.dataset.delete);
        toast('تم حذف الطرمبة');
        await refreshStations();
        renderAdmin();
      } catch (ex) { toast(ex.message); }
    });
  });

  $('#adminAds').innerHTML = ads.map((ad) => `
    <div class="admin-station">
      <img class="admin-thumb admin-thumb-ad" src="${escapeHTML(ad.photo)}" alt="" loading="lazy"
        onerror="this.onerror=null;this.src='${defaultAdPhoto(ad)}'">
      <div class="admin-station-info">
        <strong>${escapeHTML(ad.title)}</strong>
        ${ad.active ? '' : ' <span class="badge badge-closed">منتهي</span>'}
        <small>${ad.expiresAt ? 'ينتهي في ' + escapeHTML(ad.expiresAt.slice(0, 10)) : 'بدون تاريخ انتهاء'}${ad.link ? ' · بيفتح رابط عند الضغط' : ''}</small>
      </div>
      <button class="btn btn-danger btn-sm" type="button" data-delete-ad="${ad.id}">حذف</button>
    </div>`).join('') || '<p class="muted">ما في إعلانات لسه. البانر حيوري شريحة «مكان إعلانك هنا» بس.</p>';

  $('#adminAds').querySelectorAll('[data-delete-ad]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ad = ads.find((a) => a.id === btn.dataset.deleteAd);
      if (!await confirmDialog(`تحذف إعلان «${ad ? ad.title : ''}»؟`, 'نعم، احذف')) return;
      try {
        await DaleeliDB.deleteAd(currentUser, btn.dataset.deleteAd);
        toast('تم حذف الإعلان');
        await refreshAds();
        renderAdmin();
      } catch (ex) { toast(ex.message); }
    });
  });
}

/* نموذج الصورة والتمييز: يعرض حالة الطرمبة المختارة */
function syncMarketingForm() {
  const st = allStations.find((s) => s.id === $('#mkStation').value) || allStations[0];
  if (!st) return;
  $('#mkStation').value = st.id;
  $('#mkPreview').src = st.photo;
  $('#mkPhotoFile').value = '';
  $('#mkPhotoUrl').value = '';
  $('#mkFeatured').checked = Boolean(st.featured);
  $('#mkFeaturedUntil').value = st.featuredUntil ? st.featuredUntil.slice(0, 10) : '';
}

async function handleMarketing(e) {
  e.preventDefault();
  try {
    const stationId = $('#mkStation').value;
    const urlValue = $('#mkPhotoUrl').value.trim();
    let photo; /* undefined = الصورة الحالية زي ما هي */
    const uploaded = await fileToPhotoDataURL($('#mkPhotoFile').files[0]);
    if (uploaded) photo = uploaded;
    else if (urlValue === 'افتراضية') photo = '';
    else if (urlValue) photo = urlValue;
    await DaleeliDB.updateStationMarketing(currentUser, stationId, {
      photo,
      featured: $('#mkFeatured').checked,
      featuredUntil: $('#mkFeaturedUntil').value || null
    });
    toast('تم حفظ الصورة والتمييز');
    await refreshStations();
    renderAdmin();
  } catch (ex) { toast(ex.message); }
}

async function handleAddStation(e) {
  e.preventDefault();
  try {
    const uploaded = await fileToPhotoDataURL($('#stPhotoFile').files[0]);
    const st = await DaleeliDB.addStation(currentUser, {
      name: $('#stName').value,
      neighborhood: $('#stNeighborhood').value,
      lat: $('#stLat').value,
      lng: $('#stLng').value,
      ownerId: $('#stOwner').value,
      petrolStatus: $('#stPetrolStatus').value,
      dieselStatus: $('#stDieselStatus').value,
      photo: uploaded || $('#stPhotoUrl').value,
      featured: $('#stFeatured').checked,
      featuredUntil: $('#stFeaturedUntil').value || null,
      contact: $('#stContact').value
    });
    toast(`تمت إضافة «${st.name}»`);
    e.target.reset();
    $('#pickMapWrap').hidden = true;
    await refreshStations();
    renderAdmin();
  } catch (ex) { toast(ex.message); }
}

async function handleAddAd(e) {
  e.preventDefault();
  try {
    const uploaded = await fileToPhotoDataURL($('#adPhotoFile').files[0]);
    const ad = await DaleeliDB.addAd(currentUser, {
      title: $('#adTitle').value,
      photo: uploaded || $('#adPhotoUrl').value,
      link: $('#adLink').value,
      expiresAt: $('#adExpiresAt').value || null
    });
    toast(`تمت إضافة إعلان «${ad.title}»`);
    e.target.reset();
    await refreshAds();
    renderAdmin();
  } catch (ex) { toast(ex.message); }
}

async function handleAddOwner(e) {
  e.preventDefault();
  try {
    const owner = await DaleeliDB.addOwner(currentUser, {
      name: $('#owName').value,
      email: $('#owEmail').value,
      password: $('#owPassword').value
    });
    toast(`تم إنشاء حساب ${owner.name}`);
    e.target.reset();
    renderAdmin();
  } catch (ex) { toast(ex.message); }
}

/* ---------- التوجيه ---------- */
const VIEWS = ['home', 'map', 'stations', 'about', 'station', 'login', 'owner', 'admin'];
function showView(name) {
  VIEWS.forEach((v) => { document.getElementById('view-' + v).hidden = v !== name; });
  document.querySelectorAll('.bottom-nav a').forEach((a) => {
    const active = a.dataset.nav === name ||
      (name === 'station' && a.dataset.nav === 'stations');
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
}

async function route() {
  const hash = location.hash || '#/';
  if (hash.startsWith('#/station/')) {
    showView('station');
    await renderStationDetails(hash.replace('#/station/', ''));
  } else if (hash === '#/map') {
    showView('map');
    DaleeliMap.renderStations(allStations);
  } else if (hash === '#/stations') {
    showView('stations');
    renderStations();
  } else if (hash === '#/about') {
    showView('about');
  } else if (hash === '#/login') {
    showView('login');
  } else if (hash === '#/owner') {
    showView('owner');
    await renderOwner().catch((ex) => toast(ex.message));
  } else if (hash === '#/admin') {
    showView('admin');
    await renderAdmin().catch((ex) => toast(ex.message));
  } else {
    showView('home');
    renderHome();
  }
}

/* ---------- PWA: تثبيت + Service Worker ---------- */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#installBtn').hidden = false;
});
$('#installBtn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $('#installBtn').hidden = true;
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* أوفلاين اختياري */ });
  });
}

/* ---------- ربط الأحداث والبدء ---------- */
function init() {
  renderHeader();
  ['searchInput', 'neighborhoodFilter', 'fuelFilter', 'statusFilter', 'sortSelect'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderStations);
    document.getElementById(id).addEventListener('change', renderStations);
  });

  $('#homeSearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    $('#searchInput').value = $('#homeSearchInput').value;
    location.hash = '#/stations';
    renderStations();
  });

  $('#locateBtn').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('المتصفح ما بيدعم تحديد الموقع'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => DaleeliMap.showUserLocation(pos.coords.latitude, pos.coords.longitude),
      () => toast('ما قدرنا نحدد موقعك، فعّل إذن الموقع')
    );
  });

  $('#mapModeBtn').addEventListener('click', () => setMapMode('map'));
  $('#listModeBtn').addEventListener('click', () => setMapMode('list'));
  $('#ownerStationForm').addEventListener('submit', handleOwnerStation);
  $('#ownCancelBtn').addEventListener('click', resetOwnerForm);
  $('#ownGpsBtn').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('المتصفح ما بيدعم تحديد الموقع'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        $('#ownLat').value = pos.coords.latitude.toFixed(6);
        $('#ownLng').value = pos.coords.longitude.toFixed(6);
        toast('تم تحديد موقعك الحالي');
      },
      () => toast('ما قدرنا نحدد موقعك، فعّل إذن الموقع أو اختر من الخريطة')
    );
  });
  $('#ownPickBtn').addEventListener('click', () => {
    const wrap = $('#ownPickWrap');
    wrap.hidden = !wrap.hidden;
    if (!wrap.hidden) {
      DaleeliMap.initPick((lat, lng) => {
        $('#ownLat').value = lat.toFixed(6);
        $('#ownLng').value = lng.toFixed(6);
        toast('تم اختيار الموقع من الخريطة');
      }, 'ownPickMap');
    }
  });
  $('#loginForm').addEventListener('submit', handleLogin);
  $('#signupForm').addEventListener('submit', handleSignup);
  $('#adsForm').addEventListener('submit', handleAddAd);
  initAdCarousel();
  $('#addStationForm').addEventListener('submit', handleAddStation);
  $('#marketingForm').addEventListener('submit', handleMarketing);
  $('#mkStation').addEventListener('change', syncMarketingForm);
  $('#addOwnerForm').addEventListener('submit', handleAddOwner);
  $('#pickOnMapBtn').addEventListener('click', () => {
    const wrap = $('#pickMapWrap');
    wrap.hidden = !wrap.hidden;
    if (!wrap.hidden) {
      DaleeliMap.initPick((lat, lng) => {
        $('#stLat').value = lat.toFixed(6);
        $('#stLng').value = lng.toFixed(6);
        toast('تم اختيار الموقع من الخريطة');
      });
    }
  });

  window.addEventListener('hashchange', route);
  $('#homeRecent').innerHTML = '<div class="skeleton" aria-label="جاري التحميل"><div class="skeleton-card"></div><div class="skeleton-card"></div></div>';
  DaleeliDB.restoreSession()
    .then((user) => { currentUser = user; renderHeader(); })
    .catch(() => { currentUser = null; renderHeader(); })
    .then(() => Promise.all([refreshStations(), refreshAds()]))
    .then(route)
    .catch((ex) => {
      allStations = []; allAds = [];
      renderHeroStats(); renderHome(); renderStations(); renderAds();
      $('#homeRecent').innerHTML =
        '<p class="empty-state">' + escapeHTML(ex.message) + '</p>';
      $('#homeEmpty').hidden = true;
      route();
    });
}

document.addEventListener('DOMContentLoaded', init);
