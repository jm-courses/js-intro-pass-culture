const DEFAULT_COLOR = '#c0c0c011';
const CHARGING_COLOR = '#00ff00';

const chargeLevelText = document.getElementById('ptext');
const chargeIcon = document.getElementById('pcharge');
const batteryStatus = document.getElementById('battery-status');

function updateChargeLevel(percentage, isCharging) {
	const chargeColor = isCharging ? CHARGING_COLOR : computeDischargingColor(percentage);
	chargeLevelText.textContent = `${percentage}%`;
	chargeLevelText.style.fill = chargeColor;
	chargeIcon.style.display = isCharging ? 'block' : 'none';

	const carets = Array.from(document.querySelectorAll('.caret')).toReversed();
	carets.forEach((caret) => {
		caret.style.fill = DEFAULT_COLOR;
	});
	const restCarets = carets.slice(0, Math.ceil(percentage / 4));
	restCarets.forEach((caret) => {
		caret.style.fill = chargeColor;
		caret.style.animation = 'initial';
	});
	if (isCharging && percentage < 100) {
		restCarets.at(-1).style.animation = 'blinker 1s linear infinite';
	}
}

function computeDischargingColor(percentage) {
	return `hsl(${percentage} 100% 50%)`;
}

function syncFromBattery(battery) {
	const percentage = Math.round(battery.level * 100);
	updateChargeLevel(percentage, battery.charging);
	batteryStatus.textContent = battery.charging ? 'Charge en cours' : 'Sur batterie';
	batteryStatus.style.color = battery.charging
		? CHARGING_COLOR
		: computeDischargingColor(percentage);
}

function attachBatteryListeners(battery) {
	syncFromBattery(battery);
	battery.addEventListener('levelchange', () => syncFromBattery(battery));
	battery.addEventListener('chargingchange', () => syncFromBattery(battery));
}

if (typeof navigator.getBattery === 'function') {
	navigator
		.getBattery()
		.then(attachBatteryListeners)
		.catch(() => {
			chargeLevelText.textContent = '—';
			chargeLevelText.style.fill = '#888';
		});
} else {
	chargeLevelText.textContent = 'Non supporté';
	chargeLevelText.style.fill = '#888';
}
