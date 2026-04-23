// ==================== SPLASH ====================
setTimeout(() => {
    const splash = document.getElementById('splashScreen');
    splash.classList.add('fade-out');
    setTimeout(() => splash.style.display = 'none', 800);
}, 2000);

// ==================== GLOBAL ====================
let map = null, waypoints = [], polylineLayer = null, markersLayer = null, editModeActive = false;
let currentDraggableMarkers = [];
let currentUser = null;
let autoSaveInterval = null;
let hasUnsavedChanges = false;
let currentTileLayer = null;

let usersDB = {};

function loadUsersFromStorage() {
    const stored = localStorage.getItem('runvektor_users');
    if (stored) usersDB = JSON.parse(stored);
    else { usersDB = { 'runner': btoa('jogging123') }; localStorage.setItem('runvektor_users', JSON.stringify(usersDB)); }
}

function saveUsersToStorage() { localStorage.setItem('runvektor_users', JSON.stringify(usersDB)); }

function registerUser(username, password, confirmPass) {
    if (!username || username.trim() === '') { showToast('Username tidak boleh kosong', true); return false; }
    if (password.length < 4) { showToast('Password minimal 4 karakter', true); return false; }
    if (password !== confirmPass) { showToast('Konfirmasi password tidak cocok', true); return false; }
    if (usersDB[username]) { showToast('Username sudah terdaftar!', true); return false; }
    usersDB[username] = btoa(password);
    saveUsersToStorage();
    showToast('Akun berhasil dibuat! Silakan login 🎉');
    return true;
}

function loginUser(username, password) {
    if (usersDB[username] && usersDB[username] === btoa(password)) {
        currentUser = username;
        localStorage.setItem('jogging_user', username);
        document.getElementById('sideUserName').innerText = username;
        document.getElementById('authModal').classList.add('hidden');
        document.getElementById('mainApp').style.display = 'block';
        if (!map) initMapSystem(); else map.invalidateSize();
        loadTrack();
        if (autoSaveInterval) clearInterval(autoSaveInterval);
        autoSaveInterval = setInterval(() => { if (hasUnsavedChanges && currentUser && waypoints.length) saveTrack(false); }, 5000);
        showToast(`Selamat datang, ${username}! 🏃‍♂️`);
        return true;
    } else { showToast('Username atau password salah!', true); return false; }
}

function logout() {
    if (autoSaveInterval) clearInterval(autoSaveInterval);
    currentUser = null;
    localStorage.removeItem('jogging_user');
    waypoints = [];
    if (map && polylineLayer) map.removeLayer(polylineLayer);
    if (markersLayer) markersLayer.clearLayers();
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('authModal').classList.remove('hidden');
    document.getElementById('loginFormContainer').style.display = 'block';
    document.getElementById('registerFormContainer').style.display = 'none';
    showToast('Berhasil logout');
}

// ========== LAYER SATELLITE + LABEL (dengan nama jalan) ==========
function initTileLayers() {
    // Citra satelit Google Hybrid (satelit + label nama jalan)
    const hybridLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: '&copy; Google Maps',
        maxZoom: 20,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
    });

    // Street map untuk perbandingan (CartoDB Voyager)
    const streetsLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CartoDB',
        subdomains: 'abcd',
        maxZoom: 19
    });

    return { hybridLayer, streetsLayer };
}

function switchToLayer(layerName) {
    if (!map) return;
    const { hybridLayer, streetsLayer } = initTileLayers();
    if (currentTileLayer) map.removeLayer(currentTileLayer);
    if (layerName === 'satellite') {
        currentTileLayer = hybridLayer;
        document.getElementById('currentLayerLabel').innerText = 'Satellite + Labels';
    } else {
        currentTileLayer = streetsLayer;
        document.getElementById('currentLayerLabel').innerText = 'Street Map';
    }
    currentTileLayer.addTo(map);
}

// ==================== MAP & TRACKING ====================
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function totalDistance() {
    if (waypoints.length < 2) return 0;
    let sum = 0;
    for (let i = 0; i < waypoints.length - 1; i++) sum += haversineDistance(waypoints[i].lat, waypoints[i].lng, waypoints[i + 1].lat, waypoints[i + 1].lng);
    return sum;
}

function updateSidebarUI() {
    const dist = totalDistance();
    document.getElementById('sideTotalDist').innerHTML = dist.toFixed(3) + ' <span style="font-size:1rem;">km</span>';
    document.getElementById('sidePointCount').innerText = waypoints.length;
    const paceVal = parseFloat(document.getElementById('sidePaceMin').value);
    const estMin = dist * (isNaN(paceVal) ? 6 : paceVal);
    const hrs = Math.floor(estMin / 60), mins = Math.floor(estMin % 60);
    document.getElementById('sideEstTime').innerHTML = hrs > 0 ? `${hrs} jam ${mins} menit` : `${mins} menit`;
    const avgPace = isNaN(paceVal) ? 6 : paceVal;
    const paceMinInt = Math.floor(avgPace), paceSec = Math.round((avgPace - paceMinInt) * 60);
    document.getElementById('sideAvgPace').innerText = `${paceMinInt}:${paceSec.toString().padStart(2, '0')}`;
    document.getElementById('sideUndoBtn').disabled = waypoints.length === 0;
    hasUnsavedChanges = true;
    const container = document.getElementById('sideCoordList');
    if (waypoints.length === 0) { container.innerHTML = '<div style="opacity:0.5; text-align:center; padding:15px;">Klik peta untuk tambah titik</div>'; return; }
    let html = '';
    waypoints.forEach((pt, idx) => {
        html += `<div class="coord-row-side" data-index="${idx}">
                            <span>#${idx + 1}</span>
                            <span>${pt.lat.toFixed(4)}°, ${pt.lng.toFixed(4)}°</span>
                            <span style="color:#00ff88;">${idx > 0 ? haversineDistance(waypoints[idx - 1].lat, waypoints[idx - 1].lng, pt.lat, pt.lng).toFixed(2) + 'km' : 'start'}</span>
                            <i class="fas fa-trash-alt" style="color:#e74c3c;"></i>
                        </div>`;
    });
    container.innerHTML = html;
}

function updateMapPath() {
    if (!map) return;
    if (polylineLayer) map.removeLayer(polylineLayer);
    if (waypoints.length >= 2) {
        const latlngs = waypoints.map(p => [p.lat, p.lng]);
        polylineLayer = L.polyline(latlngs, { color: '#00ff88', weight: 5, opacity: 0.9 }).addTo(map);
    }
    if (markersLayer) markersLayer.clearLayers();
    if (!editModeActive) {
        waypoints.forEach((p, idx) => {
            L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'custom-marker', html: `<div style="background:linear-gradient(135deg,#00ff88,#00b4d8); width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; border:2px solid white; font-weight:bold; font-size:12px;">${idx + 1}</div>`, iconSize: [28, 28] }) }).addTo(markersLayer);
        });
    } else {
        if (currentDraggableMarkers.length) currentDraggableMarkers.forEach(m => markersLayer.removeLayer(m));
        currentDraggableMarkers = [];
        waypoints.forEach((pt, idx) => {
            const marker = L.marker([pt.lat, pt.lng], { draggable: true, icon: L.divIcon({ html: `<div style="background:#f39c12; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; border:2px solid white;"><i class="fas fa-arrows-alt" style="font-size:14px;"></i></div>`, iconSize: [32, 32] }) }).addTo(markersLayer);
            marker.on('dragend', (e) => {
                const newPos = marker.getLatLng();
                waypoints[idx] = { lat: newPos.lat, lng: newPos.lng };
                updateMapPath();
                updateSidebarUI();
                showToast(`Titik #${idx + 1} dipindah`);
            });
            currentDraggableMarkers.push(marker);
        });
    }
    if (waypoints.length > 0) {
        const bounds = L.latLngBounds(waypoints.map(p => [p.lat, p.lng]));
        map.fitBounds(bounds, { padding: [50, 50] });
    }
}

function addPoint(latlng) {
    if (editModeActive) { showToast('Matikan Edit Mode dulu', true); return; }
    waypoints.push({ lat: latlng.lat, lng: latlng.lng });
    updateMapPath();
    updateSidebarUI();
    showToast(`Titik #${waypoints.length} ditambahkan`);
}

function deletePoint(idx) {
    if (idx >= 0 && idx < waypoints.length) { waypoints.splice(idx, 1); updateMapPath(); updateSidebarUI(); showToast('Titik dihapus'); }
}

function undoLast() { if (waypoints.length) { waypoints.pop(); updateMapPath(); updateSidebarUI(); showToast('Undo berhasil'); } }
function clearAll() { if (waypoints.length && confirm('Hapus semua titik?')) { waypoints = []; updateMapPath(); updateSidebarUI(); showToast('Semua titik dihapus'); } }
function saveTrack(notify = true) { if (currentUser) { localStorage.setItem(`jogging_track_${currentUser}`, JSON.stringify({ user: currentUser, waypoints, lastSaved: new Date() })); hasUnsavedChanges = false; if (notify) showToast('Track tersimpan'); } }
function loadTrack() { if (currentUser) { const saved = localStorage.getItem(`jogging_track_${currentUser}`); if (saved) { const data = JSON.parse(saved); if (data.waypoints) { waypoints = data.waypoints; updateMapPath(); updateSidebarUI(); showToast('Track dimuat'); return; } } showToast('Tidak ada track tersimpan', true); } }
function exportGeoJSON() { if (waypoints.length === 0) { showToast('Tidak ada titik', true); return; } const geojson = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "Jalur Jogging", distance_km: totalDistance().toFixed(3) }, geometry: { type: "LineString", coordinates: waypoints.map(p => [p.lng, p.lat]) } }] }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(geojson, null, 2)], { type: "application/json" })); a.download = `runvektor_${Date.now()}.geojson`; a.click(); showToast('Ekspor GeoJSON berhasil'); }
function copyCoords() { if (waypoints.length === 0) { showToast('Tidak ada koordinat', true); return; } let text = `🏃 Jalur Lari - ${currentUser}\n`; waypoints.forEach((p, i) => text += `${i + 1}. ${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}\n`); text += `\nJarak: ${totalDistance().toFixed(3)} km`; navigator.clipboard.writeText(text); showToast('Koordinat tersalin'); }
function loadExample() { if (waypoints.length && !confirm('Ganti dengan contoh?')) return; waypoints = [{ lat: -6.2183, lng: 106.8025 }, { lat: -6.2210, lng: 106.8050 }, { lat: -6.2232, lng: 106.8093 }, { lat: -6.2240, lng: 106.8136 }, { lat: -6.2225, lng: 106.8178 }, { lat: -6.2192, lng: 106.8200 }, { lat: -6.2152, lng: 106.8195 }, { lat: -6.2127, lng: 106.8160 }, { lat: -6.2129, lng: 106.8115 }, { lat: -6.2150, lng: 106.8075 }]; updateMapPath(); updateSidebarUI(); showToast('Contoh jalur dimuat'); }
function toggleEdit() { if (waypoints.length === 0 && !editModeActive) { showToast('Buat jalur dulu', true); return; } editModeActive = !editModeActive; const btn = document.getElementById('sideEditToggle'); if (editModeActive) { btn.innerHTML = '<i class="fas fa-check"></i> Matikan Edit'; btn.classList.remove('warning'); btn.classList.add('primary'); showToast('Mode Edit ON - Seret titik'); } else { btn.innerHTML = '<i class="fas fa-edit"></i> Edit Mode'; btn.classList.remove('primary'); btn.classList.add('warning'); showToast('Mode Edit OFF'); } updateMapPath(); }

function initMapSystem() {
    map = L.map('map').setView([-6.2088, 106.8456], 14);
    const { hybridLayer, streetsLayer } = initTileLayers();
    // Default: satellite + labels (Google Hybrid)
    currentTileLayer = hybridLayer;
    currentTileLayer.addTo(map);
    markersLayer = L.layerGroup().addTo(map);
    map.on('click', (e) => addPoint(e.latlng));
    setTimeout(() => map.invalidateSize(), 200);
}

function showToast(msg, isError = false) {
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.style.background = isError ? '#e74c3c' : '#00ff88';
    toast.style.color = isError ? 'white' : '#0B1120';
    toast.innerHTML = `<i class="fas ${isError ? 'fa-exclamation-triangle' : 'fa-check-circle'}"></i> ${msg}`;
    document.body.appendChild(toast);
    setTimeout(() => { toast.remove(); }, 2800);
}

function checkAutoLogin() {
    loadUsersFromStorage();
    const saved = localStorage.getItem('jogging_user');
    if (saved && usersDB[saved]) {
        currentUser = saved;
        document.getElementById('sideUserName').innerText = saved;
        document.getElementById('authModal').classList.add('hidden');
        document.getElementById('mainApp').style.display = 'block';
        initMapSystem();
        loadTrack();
        autoSaveInterval = setInterval(() => { if (hasUnsavedChanges && currentUser && waypoints.length) saveTrack(false); }, 5000);
    } else {
        document.getElementById('authModal').classList.remove('hidden');
        document.getElementById('mainApp').style.display = 'none';
    }
}

// ==================== EVENT LISTENERS ====================
document.getElementById('loginForm').addEventListener('submit', (e) => { e.preventDefault(); loginUser(document.getElementById('loginUsername').value, document.getElementById('loginPassword').value); });
document.getElementById('registerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (registerUser(document.getElementById('regUsername').value, document.getElementById('regPassword').value, document.getElementById('regConfirmPassword').value)) {
        document.getElementById('loginFormContainer').style.display = 'block';
        document.getElementById('registerFormContainer').style.display = 'none';
        document.getElementById('loginUsername').value = document.getElementById('regUsername').value;
        document.getElementById('loginPassword').value = '';
    }
});
document.getElementById('goToRegister').addEventListener('click', () => { document.getElementById('loginFormContainer').style.display = 'none'; document.getElementById('registerFormContainer').style.display = 'block'; });
document.getElementById('goToLogin').addEventListener('click', () => { document.getElementById('loginFormContainer').style.display = 'block'; document.getElementById('registerFormContainer').style.display = 'none'; });
document.getElementById('logoutBtnSide').addEventListener('click', logout);
document.getElementById('sideUndoBtn').addEventListener('click', undoLast);
document.getElementById('sideClearBtn').addEventListener('click', clearAll);
document.getElementById('sideSaveBtn').addEventListener('click', () => saveTrack(true));
document.getElementById('sideLoadBtn').addEventListener('click', loadTrack);
document.getElementById('sideExportBtn').addEventListener('click', exportGeoJSON);
document.getElementById('sideCopyBtn').addEventListener('click', copyCoords);
document.getElementById('sideExampleBtn').addEventListener('click', loadExample);
document.getElementById('sideEditToggle').addEventListener('click', toggleEdit);
document.getElementById('sidePaceMin').addEventListener('input', updateSidebarUI);
document.getElementById('menuBtn').addEventListener('click', () => document.getElementById('sidebar').classList.add('open'));
document.getElementById('closeSidebar').addEventListener('click', () => document.getElementById('sidebar').classList.remove('open'));
document.getElementById('sideCoordList').addEventListener('click', (e) => { const row = e.target.closest('.coord-row-side'); if (row && row.dataset.index !== undefined) { if (confirm('Hapus titik ini?')) deletePoint(parseInt(row.dataset.index)); } });

let layerSatellite = true;
document.getElementById('layerControl').addEventListener('click', () => {
    if (layerSatellite) {
        switchToLayer('streets');
        layerSatellite = false;
    } else {
        switchToLayer('satellite');
        layerSatellite = true;
    }
});

window.addEventListener('resize', () => { if (map) setTimeout(() => map.invalidateSize(), 100); });

checkAutoLogin();