/* ============================================================
   دليلي — الخريطة (OpenStreetMap + Leaflet)
   لو Leaflet ما اتحملت (أوفلاين أول مرة) التطبيق بيشتغل
   بالقائمة عادي، والخريطة بتظهر لما الشبكة ترجع.
   ============================================================ */
'use strict';

const DaleeliMap = (() => {
  let mainMap = null;
  let markersLayer = null;
  let detailsMap = null;
  const pickMaps = {};
  let userMarker = null;

  const hasLeaflet = () => typeof L !== 'undefined';

  /* حالة الطرمبة العامة للعلامة: أفضل حالة متاحة */
  function overallStatus(station) {
    const order = ['available', 'crowded', 'long_queue', 'unavailable', 'closed'];
    const present = station.fuels.map((f) => f.status);
    return order.find((s) => present.includes(s)) || 'closed';
  }

  function pinIcon(status) {
    return L.divIcon({
      className: '',
      html: `<div class="map-pin pin-${status}"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 3c2.4 3.2 5 6.6 5 10a5 5 0 1 1-10 0c0-3.4 2.6-6.8 5-10z"/></svg></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 28],
      popupAnchor: [0, -26]
    });
  }

  function popupHTML(station) {
    const rows = station.fuels.map((f) => `
      <div class="popup-row">
        <span>${FUELS[f.fuel]}</span>
        <span class="badge badge-${f.status}">${STATUSES[f.status].label}</span>
      </div>`).join('');
    return `
      <div class="popup-title">${escapeHTML(station.name)}</div>
      <div>${escapeHTML(station.neighborhood)} — القضارف</div>
      ${rows}
      <div style="margin-top:.4rem"><a href="#/station/${station.id}">عرض التفاصيل</a></div>`;
  }

  function initMain() {
    if (!hasLeaflet() || mainMap) return mainMap;
    const el = document.getElementById('map');
    if (!el) return null;
    mainMap = L.map(el).setView(GEDAREF_CENTER, 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mainMap);
    markersLayer = L.layerGroup().addTo(mainMap);
    return mainMap;
  }

  function renderStations(stations) {
    if (!initMain()) return;
    markersLayer.clearLayers();
    stations.forEach((st) => {
      L.marker([st.lat, st.lng], { icon: pinIcon(overallStatus(st)) })
        .bindPopup(popupHTML(st))
        .addTo(markersLayer);
    });
    if (stations.length) {
      const bounds = L.latLngBounds(stations.map((s) => [s.lat, s.lng]));
      mainMap.fitBounds(bounds.pad(0.15));
    }
    /* الخريطة ممكن تكون مخفية في الموبايل — حدّث مقاسها */
    setTimeout(() => mainMap && mainMap.invalidateSize(), 60);
  }

  function focusStation(station) {
    if (!initMain()) return;
    mainMap.setView([station.lat, station.lng], 15);
  }

  function showUserLocation(lat, lng) {
    if (!initMain()) return;
    if (userMarker) userMarker.remove();
    userMarker = L.circleMarker([lat, lng], {
      radius: 9, color: '#10243A', weight: 3, fillColor: '#F07818', fillOpacity: 0.35
    }).addTo(mainMap).bindPopup('موقعك الحالي');
    mainMap.setView([lat, lng], 14);
  }

  function initDetails(station) {
    if (!hasLeaflet()) return;
    const el = document.getElementById('detailsMap');
    if (!el) return;
    if (detailsMap) { detailsMap.remove(); detailsMap = null; }
    detailsMap = L.map(el).setView([station.lat, station.lng], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(detailsMap);
    L.marker([station.lat, station.lng], { icon: pinIcon(overallStatus(station)) })
      .bindPopup(popupHTML(station))
      .addTo(detailsMap);
    setTimeout(() => detailsMap && detailsMap.invalidateSize(), 60);
  }

  /* خريطة اختيار موقع (أدمن أو صاحب طرمبة) */
  function initPick(onPick, elementId) {
    if (!hasLeaflet()) return;
    const id = elementId || 'pickMap';
    const el = document.getElementById(id);
    if (!el) return;
    if (!pickMaps[id]) {
      const map = L.map(el).setView(GEDAREF_CENTER, 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      let marker = null;
      map.on('click', (e) => {
        if (marker) marker.remove();
        marker = L.marker(e.latlng).addTo(map);
        onPick(e.latlng.lat, e.latlng.lng);
      });
      pickMaps[id] = map;
    }
    setTimeout(() => pickMaps[id] && pickMaps[id].invalidateSize(), 60);
  }

  return { renderStations, focusStation, showUserLocation, initDetails, initPick, overallStatus };
})();

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
