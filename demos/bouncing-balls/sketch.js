/**
 * p5.js global mode — sketch lives in setup() / draw().
 */

// ---- CONFIG (dat.gui) integration ----

const CONFIG = {
	ballsNumber: 24,
	ballsSpeed: 1,
};

const gui = new dat.GUI();
gui
	.add(CONFIG, 'ballsNumber', 1, 100)
	.name('Nb. de balles')
	.onChange((value) => {
		const diff = value - balls.length - 1;
		if (diff > 0) {
			for (let i = 0; i < diff; i++) {
				createBall();
			}
		} else {
			balls = balls.slice(0, value);
		}
	});
gui.add(CONFIG, 'ballsSpeed', -10, 10, 0.1).name('Vitesse balles');

// ---- STATS.js (FPS counter) integration ----

const stats = new Stats();
stats.showPanel(0);
stats.dom.style.position = 'fixed';
stats.dom.style.top = 0;
stats.dom.style.left = 0;
stats.dom.style.zIndex = 10000;
document.body.appendChild(stats.dom);

// ---- p5 Sketch SETUP ----

let balls = [];

// biome-ignore lint/correctness/noUnusedVariables: p5.js global mode
function setup() {
	const canvas = createCanvas(windowWidth, windowHeight);
	canvas.parent('p5-root');
	for (let i = 0; i < CONFIG.ballsNumber; i++) {
		createBall();
	}
}

// biome-ignore lint/correctness/noUnusedVariables: p5.js global mode
function draw() {
	if (stats) stats.begin();
	background('#2c1a2a');
	colorMode(HSB, 360, 100, 100, 100);
	noStroke();
	for (const b of balls) {
		b.x += b.vx * CONFIG.ballsSpeed;
		b.y += b.vy * CONFIG.ballsSpeed;
		if (b.x < b.r || b.x > width - b.r) b.vx *= -1;
		if (b.y < b.r || b.y > height - b.r) b.vy *= -1;
		b.x = constrain(b.x, b.r, width - b.r);
		b.y = constrain(b.y, b.r, height - b.r);
		fill(b.color, 70, 95, 85);
		circle(b.x, b.y, b.r * 2);
	}
	if (stats) stats.end();
}

function createBall() {
	balls.push({
		x: random(width),
		y: random(height),
		vx: random(-4, 4),
		vy: random(-4, 4),
		r: random(10, 28),
		color: random(360),
	});
}

// biome-ignore lint/correctness/noUnusedVariables: p5.js global mode
function windowResized() {
	resizeCanvas(windowWidth, windowHeight);
}
