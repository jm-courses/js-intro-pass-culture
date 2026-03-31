/**
 * p5.js global mode — sketch lives in setup() / draw().
 * Replace this file with your own logic; keep index.html script order as-is.
 */

const CONFIG = {
  ballsNumber: 24,
  accelerator: 1,
}

let balls = [];

const gui = new dat.GUI();
const ballsNumber = gui.add(CONFIG, 'ballsNumber', 1, 100);
gui.add(CONFIG, 'accelerator', -10, 10, 0.1);

ballsNumber.onChange((value) => {
  const diff = value - balls.length;  
  if (diff > 0) {
    for (let i = 0; i < diff; i++) {
      balls.push({
        x: random(width),
        y: random(height),
        vx: random(-4, 4),
        vy: random(-4, 4),
        r: random(10, 28),
        color: random(360),
      });
    }
  } else {
    balls = balls.slice(0, value);
  }
});

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent("p5-root");
  for (let i = 0; i < CONFIG.ballsNumber; i++) {
    balls.push({
      x: random(width),
      y: random(height),
      vx: random(-4, 4),
      vy: random(-4, 4),
      r: random(10, 28),
      color: random(360),
    });
  }
}

function draw() {
  background(18, 20, 24);
  colorMode(HSB, 360, 100, 100, 100);
  noStroke();
  for (const b of balls) {
    b.x += b.vx * CONFIG.accelerator;
    b.y += b.vy * CONFIG.accelerator;
    if (b.x < b.r || b.x > width - b.r) b.vx *= -1;
    if (b.y < b.r || b.y > height - b.r) b.vy *= -1;
    b.x = constrain(b.x, b.r, width - b.r);
    b.y = constrain(b.y, b.r, height - b.r);
    fill(b.color, 70, 95, 85);
    circle(b.x, b.y, b.r * 2);
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
