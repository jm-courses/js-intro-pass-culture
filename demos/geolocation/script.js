let locationMarker = null;

function updateMap(position) {
	const latitude = position.coords.latitude;
	const longitude = position.coords.longitude;

	window.demoMap.setView([latitude, longitude], 15);

	if (locationMarker) {
		window.demoMap.removeLayer(locationMarker);
	}
	locationMarker = L.marker([latitude, longitude]).addTo(window.demoMap);
	locationMarker.bindPopup('Votre position approximative');

	document.getElementById('coords').innerHTML =
		`Latitude: <output>${latitude.toFixed(6)}</output>, Longitude: <output>${longitude.toFixed(6)}</output>`;
}

function geolocationInaccessible(err) {
	document.getElementById('coords').textContent = '';
	alert(err.message);
}

function requestLocation() {
	document.getElementById('coords').textContent = 'Localisation en cours…';
	if (navigator.geolocation) {
		navigator.geolocation.getCurrentPosition(updateMap, geolocationInaccessible, {
			enableHighAccuracy: true,
			timeout: 15000,
			maximumAge: 0,
		});
	} else {
		document.getElementById('coords').textContent = '';
		alert('Votre navigateur ne supporte pas la fonctionnalité de géolocalisation.');
	}
}

function createMap() {
	window.demoMap = L.map('map').setView([48.8584, 2.2945], 2);
	L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
		maxZoom: 19,
		attribution:
			'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
	}).addTo(window.demoMap);
}

document.addEventListener('DOMContentLoaded', () => {
	createMap();
	document.getElementById('request-location').addEventListener('click', requestLocation);
});
