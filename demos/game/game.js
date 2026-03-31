/**
 * Phaser 3 platformer — static map 1536×901.
 * Platform hitboxes from transcribed rects (colliders mask not loaded at runtime).
 */

const MAP_W = 1536;
const MAP_H = 901;
/**
 * Canvas display zoom only (`scale.zoom`): world stays MAP_W×MAP_H; coords in code unchanged.
 * Phaser maps pointer/gamepad correctly (avoid raw CSS transform on the canvas for that).
 * 1 = 100% size; e.g. 0.75 = 75% on screen.
 */
const DISPLAY_SCALE = 0.7;

/** Physics: walkable colliders (x, y, width, height) — top-left origin */
const PLATFORM_COLLIDERS = [
	{ x: 0, y: 790, w: 565, h: 116 },
	{ x: 730, y: 790, w: 270, h: 116 },
	{ x: 1004, y: 698, w: 108, h: 94 },
	{ x: 1112, y: 634, w: 328, h: 88 },
	{ x: 282, y: 443, w: 355, h: 66 },
	{ x: 826, y: 448, w: 117, h: 62 },
	{ x: 1106, y: 447, w: 117, h: 57 },
	{ x: 1320, y: 528, w: 220, h: 66 },
	{ x: 1438, y: 221, w: 21, h: 310 },
	{ x: 0, y: 289, w: 114, h: 62 },
	{ x: 82, y: 351, w: 115, h: 60 },
	{ x: 246, y: 195, w: 117, h: 60 }, // OK
	{ x: 510, y: 165, w: 118, h: 60 }, // OK
	{ x: 735, y: 158, w: 117, h: 62 }, // OK
	{ x: 918, y: 159, w: 117, h: 59 }, // OK
	{ x: 1200, y: 154, w: 336, h: 60 },
];

/** Visual only: tiled platform-sprite rects (independent from colliders) */
const PLATFORM_VISUALS = [
	// { x: 0, y: 785, w: 576, h: 116 },
	// { x: 750, y: 785, w: 254, h: 116 },
	// { x: 1004, y: 698, w: 108, h: 94 },
	// { x: 1112, y: 634, w: 328, h: 88 },
	{ x: 282, y: 443, w: 355, h: 66 },
	{ x: 826, y: 448, w: 100, h: 62 },
	{ x: 1106, y: 447, w: 106, h: 57 },
	{ x: 1320, y: 528, w: 60, h: 66 },
	{ x: 0, y: 289, w: 114, h: 62 },
	{ x: 82, y: 351, w: 80, h: 70 },
	{ x: 246, y: 195, w: 117, h: 71 },
	{ x: 510, y: 165, w: 83, h: 68 },
	{ x: 735, y: 158, w: 117, h: 62 },
	{ x: 918, y: 159, w: 66, h: 59 },
	// { x: 1234, y: 155, w: 302, h: 66 },
];

/** Yellow: spawn — feet on floor surface */
const SPAWN = { x: 41, feetY: 750 };

/** Red: sting obstacles (x, y, width, height) — top-left origin; Arcade = AABB per rect */
const STING_RECTS = [
	{ x: 505, y: 405, w: 43, h: 41 },
	{ x: 462, y: 406, w: 43, h: 41 },
];

/** Blue: badge */
const BADGE_RECT = { x: 1331, y: 66, w: 62, h: 62 };
/** Vertical bob amplitude (px) and half-cycle duration for levitation tween */
const BADGE_FLOAT_AMPLITUDE = 15;
const BADGE_FLOAT_DURATION_MS = 600;

const CHAR_W = 132;
const CHAR_H = 166;
/** Visual scale (body + offsets use texture space; world size follows this). */
const PLAYER_SCALE = 0.5;
const BODY_W = 85;
const BODY_H = 155;
const BODY_OX = (CHAR_W - BODY_W) / 2;
const BODY_OY = CHAR_H - BODY_H;

const MOVE_SPEED = 310;
/** Tuned with GRAVITY_Y so apex stays in the same ballpark as before */
const JUMP_VELOCITY = -580;
const GRAVITY_Y = 1450;
const GAMEPAD_DEADZONE = 0.2;
/** Ignore head-bump on platform underside (common one-way / pass-through-bottom pattern). */
const UPWARD_PASS_EPS = 2;

function createPixelTexture(scene, key) {
	const g = scene.make.graphics({ x: 0, y: 0, add: false });
	g.fillStyle(0xffffff);
	g.fillRect(0, 0, 1, 1);
	g.generateTexture(key, 1, 1);
	g.destroy();
}

function tilePlatformSprites(scene, textureKey, tileW, rect, depth) {
	for (let px = rect.x; px < rect.x + rect.w; px += tileW) {
		scene.add.image(px, rect.y, textureKey).setOrigin(0, 0).setDepth(depth);
	}
}

class MainScene extends Phaser.Scene {
	constructor() {
		super({ key: 'MainScene' });
	}

	preload() {
		this.load.image('bg', 'assets/fond.png');
		this.load.image('character', 'assets/character.png');
		this.load.image('platform', 'assets/platform-sprite.png');
		this.load.image('sting', 'assets/sting.png');
		this.load.image('badge', 'assets/badge-pass-culture.png');
		this.load.once('complete', () => {
			['character', 'platform', 'sting', 'badge', 'bg'].forEach((key) => {
				this.textures.get(key)?.setFilter?.(Phaser.Textures.FilterMode.NEAREST);
			});
		});
	}

	create() {
		this.gameWon = false;
		this.prevPadA = false;

		createPixelTexture(this, 'px');

		this.add.image(0, 0, 'bg').setOrigin(0, 0).setDepth(-10);

		const tw = this.textures.get('platform').getSourceImage().width;
		const depthTiles = -5;
		for (let i = 0; i < PLATFORM_VISUALS.length; i++) {
			tilePlatformSprites(this, 'platform', tw, PLATFORM_VISUALS[i], depthTiles);
		}

		const platforms = this.physics.add.staticGroup();
		for (let i = 0; i < PLATFORM_COLLIDERS.length; i++) {
			const p = PLATFORM_COLLIDERS[i];
			const block = platforms.create(p.x + p.w / 2, p.y + p.h / 2, 'px');
			block.setDisplaySize(p.w, p.h);
			block.refreshBody();
			block.setAlpha(0);
		}

		const stings = this.physics.add.staticGroup();
		for (let i = 0; i < STING_RECTS.length; i++) {
			const r = STING_RECTS[i];
			const sting = stings.create(r.x + r.w / 2, r.y + r.h / 2, 'sting');
			sting.setDisplaySize(r.w, r.h);
			sting.refreshBody();
			sting.setDepth(2);
		}

		const badge = this.physics.add.staticSprite(
			BADGE_RECT.x + BADGE_RECT.w / 2,
			BADGE_RECT.y + BADGE_RECT.h / 2,
			'badge'
		);
		const badgeTex = this.textures.get('badge').getSourceImage();
		const bw = badgeTex.width;
		const bh = badgeTex.height;
		badge.body.setSize(BADGE_RECT.w, BADGE_RECT.h);
		badge.body.setOffset((bw - BADGE_RECT.w) / 2, (bh - BADGE_RECT.h) / 2);
		// Do not call badge.refreshBody() here — it resets the body to the full texture size.
		badge.setDepth(2);

		const badgeFloatY = badge.y - BADGE_FLOAT_AMPLITUDE;
		this.tweens.add({
			targets: badge,
			y: badgeFloatY,
			duration: BADGE_FLOAT_DURATION_MS,
			ease: 'Sine.easeInOut',
			yoyo: true,
			repeat: -1,
		});

		this.player = this.physics.add.sprite(SPAWN.x, SPAWN.feetY, 'character');
		this.player.setOrigin(0.5, 1);
		this.player.setScale(PLAYER_SCALE);
		this.player.setCollideWorldBounds(false);
		this.player.body.setSize(BODY_W, BODY_H);
		this.player.body.setOffset(BODY_OX, BODY_OY);
		this.player.refreshBody();
		this.player.setDepth(5);

		this.spawnPoint = { x: SPAWN.x, y: SPAWN.feetY };

		this.physics.add.collider(this.player, platforms, null, this.shouldCollideWithPlatform, this);

		this.physics.add.overlap(
			this.player,
			stings,
			() => {
				if (this.gameWon) return;
				this.respawn();
			},
			null,
			this
		);

		this.physics.add.overlap(
			this.player,
			badge,
			() => {
				if (this.gameWon) return;
				this.gameWon = true;
				this.player.setVelocity(0, 0);
				this.player.body.setAllowGravity(false);
				this.showWin();
			},
			null,
			this
		);

		this.cursors = this.input.keyboard.createCursorKeys();
		this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
		this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
		this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
		this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

		this.winOverlay = this.add
			.container(MAP_W / 2, MAP_H / 2)
			.setDepth(100)
			.setVisible(false);
		const winBg = this.add.rectangle(0, 0, MAP_W + 80, MAP_H + 80, 0x000000, 0.65);
		const winText = this.add
			.text(0, 0, 'BRAVO ! Tu as ton pass Culture !', {
				fontFamily: 'system-ui, sans-serif',
				fontSize: '96px',
				fontStyle: 'bold',
				color: '#ffffff',
			})
			.setOrigin(0.5);
		this.winOverlay.add([winBg, winText]);
	}

	showWin() {
		this.winOverlay.setVisible(true);
	}

	respawn() {
		this.player.setPosition(this.spawnPoint.x, this.spawnPoint.y);
		this.player.setVelocity(0, 0);
	}

	/**
	 * Arcade has no built-in one-way platforms; collider `processCallback` is the usual approach.
	 * Skip collision when moving up into a platform from below (head hits underside).
	 */
	shouldCollideWithPlatform(player, platform) {
		/* const pb = player.body;
		const tb = platform.body;
		if (pb.velocity.y < 0 && pb.bottom > tb.top + UPWARD_PASS_EPS) {
			return false;
		} */
		return true;
	}

	applyMovementFromGamepad(pad) {
		let vx = null;
		let flip = null;

		if (pad.left) {
			vx = -MOVE_SPEED;
			flip = true;
		} else if (pad.right) {
			vx = MOVE_SPEED;
			flip = false;
		}

		if (pad.axes && pad.axes.length > 0) {
			const ax = pad.axes[0].getValue();
			if (Math.abs(ax) >= GAMEPAD_DEADZONE) {
				vx = ax * MOVE_SPEED;
				flip = ax < 0;
			}
		}

		if (vx !== null) {
			this.player.setVelocityX(vx);
			if (flip !== null) {
				this.player.setFlipX(flip);
			}
			return true;
		}
		return false;
	}

	applyMovementFromKeyboard() {
		if (this.cursors.left.isDown || this.keyA.isDown) {
			this.player.setVelocityX(-MOVE_SPEED);
			this.player.setFlipX(true);
			return;
		}
		if (this.cursors.right.isDown || this.keyD.isDown) {
			this.player.setVelocityX(MOVE_SPEED);
			this.player.setFlipX(false);
			return;
		}
		this.player.setVelocityX(0);
	}

	update() {
		if (this.gameWon) {
			return;
		}

		const body = this.player.body;
		const onGround = body.blocked.down || body.touching.down;

		const pad = this.input.gamepad ? this.input.gamepad.getPad(0) : null;
		if (pad) {
			const used = this.applyMovementFromGamepad(pad);
			if (!used) {
				this.applyMovementFromKeyboard();
			}
		} else {
			this.applyMovementFromKeyboard();
		}

		const half = this.player.body.width / 2;
		this.player.x = Phaser.Math.Clamp(this.player.x, half, MAP_W - half);

		if (body.bottom > MAP_H) {
			this.respawn();
		}

		const jumpKey =
			Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
			Phaser.Input.Keyboard.JustDown(this.keyW) ||
			Phaser.Input.Keyboard.JustDown(this.keySpace);

		let padJump = false;
		const aButton = pad?.buttons?.[0];
		if (aButton !== undefined) {
			const aDown = aButton.value > 0.5;
			padJump = aDown && !this.prevPadA;
			this.prevPadA = aDown;
		} else {
			this.prevPadA = false;
		}

		if (onGround && (jumpKey || padJump)) {
			this.player.setVelocityY(JUMP_VELOCITY);
		}
	}
}

const config = {
	type: Phaser.AUTO,
	backgroundColor: '#000000',
	pixelArt: true,
	roundPixels: true,
	scale: {
		mode: Phaser.Scale.NONE,
		parent: 'game-container',
		width: MAP_W,
		height: MAP_H,
		zoom: DISPLAY_SCALE,
		autoCenter: Phaser.Scale.CENTER_BOTH,
	},
	physics: {
		default: 'arcade',
		arcade: {
			gravity: { y: GRAVITY_Y },
			debug: false,
		},
	},
	input: {
		gamepad: true,
	},
	scene: MainScene,
};

new Phaser.Game(config);
