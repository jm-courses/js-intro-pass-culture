const titleEl = document.getElementById('title');
const descEl = document.getElementById('description');
const titleCounter = document.getElementById('title-counter');
const descCounter = document.getElementById('desc-counter');
const dictateBtn = document.getElementById('dictate');
const readBtn = document.getElementById('read-content');
const statusEl = document.getElementById('dictate-status');

const hasSpeechSynthesis = typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis;

function pickFrenchVoice() {
	const voices = speechSynthesis.getVoices();
	return (
		voices.find((v) => /^fr(-|$)/i.test(v.lang)) ||
		voices.find((v) => /french/i.test(v.name)) ||
		null
	);
}

function speakDescription() {
	const text = descEl.value.trim();
	if (!text || !hasSpeechSynthesis) return;
	speechSynthesis.cancel();
	const utter = new SpeechSynthesisUtterance(text);
	utter.lang = 'fr-FR';
	const voice = pickFrenchVoice();
	if (voice) utter.voice = voice;
	speechSynthesis.speak(utter);
}

function updateReadButtonVisibility() {
	const show = hasSpeechSynthesis && descEl.value.trim().length > 0;
	readBtn.hidden = !show;
	if (!show && hasSpeechSynthesis) speechSynthesis.cancel();
}

function updateCounters() {
	titleCounter.textContent = `${titleEl.value.length}/90`;
	descCounter.textContent = `${descEl.value.length}/10000`;
	updateReadButtonVisibility();
}

titleEl.addEventListener('input', updateCounters);
descEl.addEventListener('input', updateCounters);
updateCounters();

if (hasSpeechSynthesis) {
	speechSynthesis.addEventListener('voiceschanged', () => {
		updateReadButtonVisibility();
	});
}

readBtn.addEventListener('click', speakDescription);

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
	dictateBtn.disabled = true;
	statusEl.textContent = 'Reconnaissance vocale non supportée par ce navigateur.';
	statusEl.classList.add('error');
}

const recognition = new SpeechRecognition();
recognition.lang = 'fr-FR';
recognition.continuous = false;
recognition.interimResults = false;

function setListening(on) {
	dictateBtn.disabled = on;
	dictateBtn.classList.toggle('listening', on);
	dictateBtn.textContent = on ? 'Écoute…' : 'Dicter le contenu';
	if (!on) statusEl.textContent = '';
}

recognition.onresult = (event) => {
	const last = event.results.length - 1;
	const transcript = event.results[last][0].transcript.trim();
	if (!transcript) return;
	const before = descEl.value;
	const sep = before && !/\s$/.test(before) ? ' ' : '';
	descEl.value = (before + sep + transcript).slice(0, 10000);
	updateCounters();
};

recognition.onerror = (event) => {
	setListening(false);
	if (event.error === 'aborted' || event.error === 'no-speech') {
		statusEl.textContent = event.error === 'no-speech' ? 'Aucune parole détectée. Réessayez.' : '';
		if (event.error === 'no-speech') statusEl.classList.add('error');
		return;
	}
	statusEl.textContent = `Erreur : ${event.error}`;
	statusEl.classList.add('error');
};

recognition.onend = () => {
	setListening(false);
};

dictateBtn.addEventListener('click', () => {
	if (dictateBtn.disabled && dictateBtn.classList.contains('listening')) return;
	statusEl.classList.remove('error');
	if (hasSpeechSynthesis) speechSynthesis.cancel();
	try {
		setListening(true);
		statusEl.textContent = "Parlez ; la reconnaissance s'arrête après une pause.";
		recognition.start();
	} catch (e) {
		setListening(false);
		statusEl.textContent = 'Impossible de démarrer la reconnaissance.';
		statusEl.classList.add('error');
	}
});
