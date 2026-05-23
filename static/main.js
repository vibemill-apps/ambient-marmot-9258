(function() {
    'use strict';

    const map = L.map('map').setView([42.3601, -71.0942], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19
    }).addTo(map);

    let markers = [];
    let pointsData = [];
    let activeId = null;
    let pendingLatLng = null;

    const pointListEl = document.getElementById('point-list');
    const filterCat = document.getElementById('filter-category');
    const filterMin = document.getElementById('filter-min');
    const filterMax = document.getElementById('filter-max');
    const addName = document.getElementById('add-name');
    const addSignal = document.getElementById('add-signal');
    const addCategory = document.getElementById('add-category');
    const addBtn = document.getElementById('add-btn');

    // click on map to set pending location for add form
    map.on('click', function(e) {
        pendingLatLng = e.latlng;
        L.popup()
            .setLatLng(e.latlng)
            .setContent('Location set. Fill form and click "Add Point".')
            .openOn(map);
    });

    function signalClass(val) {
        if (val >= -50) return 'signal-strong';
        if (val >= -70) return 'signal-mid';
        return 'signal-weak';
    }

    function renderList(points) {
        pointListEl.innerHTML = '';
        if (points.length === 0) {
            pointListEl.innerHTML = '<div style="color:#8a92b0; text-align:center; padding:1rem;">No points match filters.</div>';
            return;
        }
        points.forEach(p => {
            const card = document.createElement('div');
            card.className = 'point-card' + (p.id === activeId ? ' active' : '');
            card.dataset.id = p.id;
            card.innerHTML = `
                <div class="name">${escHtml(p.name)}</div>
                <div class="meta">
                    <span>${escHtml(p.category)}</span>
                    <span class="signal ${signalClass(p.signal_strength)}">${p.signal_strength} dBm</span>
                </div>
            `;
            card.addEventListener('click', function() {
                const marker = markers.find(m => m.options.id === p.id);
                if (marker) {
                    map.setView(marker.getLatLng(), 17);
                    marker.openPopup();
                    activeId = p.id;
                    updateListHighlight();
                }
            });
            pointListEl.appendChild(card);
        });
    }

    function escHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function updateListHighlight() {
        document.querySelectorAll('.point-card').forEach(card => {
            card.classList.toggle('active', parseInt(card.dataset.id) === activeId);
        });
    }

    function loadPoints() {
        const cat = filterCat.value;
        const min = parseInt(filterMin.value) || -100;
        const max = parseInt(filterMax.value) || 0;
        let url = '/api/points?min_signal=' + min + '&max_signal=' + max;
        if (cat !== 'all') url += '&category=' + encodeURIComponent(cat);
        
        fetch(url)
            .then(r => r.json())
            .then(data => {
                pointsData = data;
                // clear old markers
                markers.forEach(m => map.removeLayer(m));
                markers = [];
                
                data.forEach(p => {
                    const color = p.signal_strength >= -50 ? '#4caf50' : p.signal_strength >= -70 ? '#ff9800' : '#f44336';
                    const icon = L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="background:${color}; width:22px; height:22px; border-radius:50%; border:3px solid white; box-shadow:0 2px 6px rgba(0,0,0,0.4); display:flex; align-items:center; justify-content:center; font-size:10px; color:white; font-weight:bold;">${p.signal_strength}</div>`,
                        iconSize: [22, 22],
                        iconAnchor: [11, 11],
                        popupAnchor: [0, -15]
                    });
                    const marker = L.marker([p.lat, p.lng], { icon, id: p.id });
                    marker.bindPopup(`
                        <b>${escHtml(p.name)}</b><br>
                        Signal: <strong>${p.signal_strength} dBm</strong> (${signalLabel(p.signal_strength)})<br>
                        ${p.description ? '<i>' + escHtml(p.description) + '</i><br>' : ''}
                        <span style="color:#888;">Category: ${p.category}</span>
                    `);
                    marker.on('click', function() {
                        activeId = p.id;
                        updateListHighlight();
                        // scroll list item into view
                        const card = document.querySelector(`.point-card[data-id="${p.id}"]`);
                        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    });
                    marker.addTo(map);
                    markers.push(marker);
                });
                renderList(data);
            });
    }

    function signalLabel(val) {
        if (val >= -50) return 'Excellent';
        if (val >= -65) return 'Good';
        if (val >= -75) return 'Fair';
        return 'Weak';
    }

    // filter change events
    filterCat.addEventListener('change', loadPoints);
    filterMin.addEventListener('change', loadPoints);
    filterMax.addEventListener('change', loadPoints);

    // add point
    addBtn.addEventListener('click', function() {
        const name = addName.value.trim();
        const signal = parseInt(addSignal.value);
        const category = addCategory.value;
        
        let lat, lng;
        if (pendingLatLng) {
            lat = pendingLatLng.lat;
            lng = pendingLatLng.lng;
        } else {
            const center = map.getCenter();
            lat = center.lat;
            lng = center.lng;
        }
        
        if (!name) {
            alert('Please enter a location name.');
            return;
        }
        
        const payload = {
            lat: lat,
            lng: lng,
            name: name,
            category: category,
            signal_strength: signal,
            description: 'Submitted via crowdsource app'
        };
        
        fetch('/api/points', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        .then(r => r.json())
        .then(data => {
            if (data.status === 'ok') {
                addName.value = '';
                addSignal.value = '-60';
                pendingLatLng = null;
                loadPoints();
            } else {
                alert('Error adding point: ' + JSON.stringify(data));
            }
        })
        .catch(err => alert('Network error: ' + err));
    });

    // initial load
    loadPoints();
    // refresh every 30 seconds
    setInterval(loadPoints, 30000);
})();
