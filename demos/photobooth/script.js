const video = document.getElementById('preview');
const snapBtn = document.getElementById('snap');
const recordBtn = document.getElementById('record');
const statusEl = document.getElementById('status');
const strip = document.getElementById('strip');
const canvas = document.getElementById('capture');
const ctx = canvas.getContext('2d');

let stream = null;
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;

const RECORD_LABEL = '🎬 Enregistrer une vidéo';
const STOP_LABEL = "⏹ Arrêter l'enregistrement";

function setStatus(msg, isError = false) {
	statusEl.textContent = msg;
	statusEl.classList.toggle('error', isError);
}

async function startCamera() {
	const tryStream = async (constraints) => navigator.mediaDevices.getUserMedia(constraints);

	try {
		try {
			stream = await tryStream({
				video: { facingMode: 'user' },
				audio: true,
			});
		} catch (e) {
			if (e.name === 'OverconstrainedError' || e.name === 'ConstraintNotSatisfiedError') {
				stream = await tryStream({ video: true, audio: true });
			} else {
				throw e;
			}
		}
		video.srcObject = stream;
		snapBtn.disabled = false;
		setStatus('Caméra prête.');
	} catch (err) {
		console.error(err);
		setStatus(
			err.name === 'NotAllowedError'
				? "Accès à la caméra refusé. Autorisez l'accès à la caméra dans la fenêtre du navigateur ou les paramètres du site."
				: `Impossible d'ouvrir la caméra : ${err.message || String(err)}`,
			true
		);
	}

	if (stream && typeof MediaRecorder !== 'undefined') {
		recordBtn.disabled = false;
	} else if (!stream) {
		recordBtn.disabled = true;
	} else {
		recordBtn.disabled = true;
		setStatus(
			'Caméra prête — MediaRecorder indisponible sur ce navigateur (vidéo désactivée).',
			false
		);
	}
}

function pickRecorderMimeType() {
	const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
	for (const type of candidates) {
		if (MediaRecorder.isTypeSupported(type)) return type;
	}
	return '';
}

function appendRecordedVideo(blob) {
	const url = URL.createObjectURL(blob);
	const el = document.createElement('video');
	el.className = 'gallery-capture';
	el.src = url;
	el.controls = true;
	el.playsInline = true;
	el.muted = false;
	el.setAttribute('aria-label', 'Vidéo enregistrée');
	strip.appendChild(el);
	strip.scrollTo({ left: strip.scrollWidth, behavior: 'smooth' });
}

function startRecording() {
	if (!stream || isRecording) return;

	recordedChunks = [];
	const mimeType = pickRecorderMimeType();
	const options = mimeType ? { mimeType } : {};

	try {
		mediaRecorder = new MediaRecorder(stream, options);
	} catch (e) {
		console.error(e);
		setStatus(`Impossible de démarrer l'enregistrement : ${e.message || String(e)}`, true);
		return;
	}

	mediaRecorder.ondataavailable = (ev) => {
		if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
	};

	mediaRecorder.onerror = (ev) => {
		console.error(ev.error);
		setStatus("Erreur pendant l'enregistrement.", true);
		snapBtn.disabled = false;
		isRecording = false;
		recordBtn.textContent = RECORD_LABEL;
	};

	mediaRecorder.onstop = () => {
		const type = mediaRecorder.mimeType || 'video/webm';
		const blob = new Blob(recordedChunks, { type });
		recordedChunks = [];
		mediaRecorder = null;
		if (blob.size > 0) {
			appendRecordedVideo(blob);
			setStatus('Enregistrement terminé.');
		} else {
			setStatus('Aucune donnée vidéo capturée.', true);
		}
		snapBtn.disabled = false;
		isRecording = false;
		recordBtn.textContent = RECORD_LABEL;
	};

	mediaRecorder.start(250);
	isRecording = true;
	snapBtn.disabled = true;
	recordBtn.textContent = STOP_LABEL;
	setStatus('Enregistrement en cours…');
}

function stopRecording() {
	if (!mediaRecorder || mediaRecorder.state !== 'recording') return;
	mediaRecorder.stop();
}

function toggleRecording() {
	if (!stream) return;
	if (isRecording) {
		stopRecording();
	} else {
		startRecording();
	}
}

function takePhoto() {
	if (!stream || isRecording || video.readyState < 2) return;

	const w = video.videoWidth;
	const h = video.videoHeight;
	if (!w || !h) return;

	canvas.width = w;
	canvas.height = h;
	ctx.drawImage(video, 0, 0, w, h);

	const img = document.createElement('img');
	img.src = canvas.toDataURL('image/jpeg', 0.92);
	img.alt = 'Photos et vidéos capturées';
	strip.appendChild(img);
	strip.scrollTo({ left: strip.scrollWidth, behavior: 'smooth' });
}

snapBtn.addEventListener('click', takePhoto);
recordBtn.addEventListener('click', toggleRecording);

window.addEventListener('beforeunload', () => {
	if (mediaRecorder && mediaRecorder.state === 'recording') {
		mediaRecorder.stop();
	}
	if (stream) {
		stream.getTracks().forEach((t) => {
			t.stop();
		});
	}
});

startCamera();
