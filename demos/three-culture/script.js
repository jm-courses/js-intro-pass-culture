import { GUI } from 'https://esm.sh/dat.gui@0.7.9';
import * as THREE from 'https://esm.sh/three@0.170.0';
import { OrbitControls } from 'https://esm.sh/three@0.170.0/addons/controls/OrbitControls.js';
import { VertexNormalsHelper } from 'https://esm.sh/three@0.170.0/addons/helpers/VertexNormalsHelper.js';
import Stats from 'https://esm.sh/three@0.170.0/addons/libs/stats.module.js';
import { MTLLoader } from 'https://esm.sh/three@0.170.0/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'https://esm.sh/three@0.170.0/addons/loaders/OBJLoader.js';

const container = document.getElementById('canvas-container');
const statsMount = document.getElementById('stats-mount');
const guiMount = document.getElementById('gui-mount');

// ---- STATS.js (FPS counter) integration ----
const stats = new Stats();
statsMount.appendChild(stats.dom);

// ---- dat.gui (controls) integration ----
const gui = new GUI({ autoPlace: false, width: 260 });
guiMount.appendChild(gui.domElement);

// ------------------------
// ---- 3D Scene setup ----
// ------------------------

const scene = new THREE.Scene();

const near = 0.1;
const far = 100;
const perspectiveCamera = new THREE.PerspectiveCamera(
	55,
	window.innerWidth / window.innerHeight,
	near,
	far
);
perspectiveCamera.position.set(0, 0, 1);

const orthographicCamera = new THREE.OrthographicCamera(-1, 1, 3, -1, near, far);
orthographicCamera.position.copy(perspectiveCamera.position);
orthographicCamera.quaternion.copy(perspectiveCamera.quaternion);

/**
 * Match ortho frustum vertical span to perspective vertical FOV at the target plane
 * (distance = camera → controls.target), same aspect as perspectiveCamera.
 */
function matchOrthoFrustumToPerspective(ortho, persp, target) {
	const dist = persp.position.distanceTo(target);
	const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(persp.fov * 0.5)) * dist;
	const aspect = persp.aspect;
	const halfH = viewHeight / 2;
	const halfW = halfH * aspect;
	ortho.left = -halfW;
	ortho.right = halfW;
	ortho.top = halfH;
	ortho.bottom = -halfH;
	ortho.near = persp.near;
	ortho.far = persp.far;
	ortho.updateProjectionMatrix();
}

function syncCameraPose(dst, src) {
	dst.position.copy(src.position);
	dst.quaternion.copy(src.quaternion);
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
container.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.52);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.95);
keyLight.position.set(1.1, 1, 2);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xc4a5ff, 0.95);
rimLight.position.set(-1.2, -0.8, -0.5);
scene.add(rimLight);

const glowLight = new THREE.PointLight(0xe8d4ff, 8, 14, 1.6);
/** Oscillation on X: x(t) = center - A*cos(ωt) → left at t=0, right at ωt=π */
const glowMotion = {
	centerX: 0,
	y: 0,
	z: 1.2,
	amplitude: 1.25,
	angularSpeed: 1.15,
};
glowLight.position.set(glowMotion.centerX - glowMotion.amplitude, glowMotion.y, glowMotion.z);
scene.add(glowLight);

const debugRoot = new THREE.Group();
debugRoot.name = 'debug_helpers';
debugRoot.visible = false;
scene.add(debugRoot);

debugRoot.add(new THREE.AxesHelper(1.25));
debugRoot.add(new THREE.GridHelper(8, 16, 0x6b6b6b, 0xcfcfcf));
debugRoot.add(new THREE.DirectionalLightHelper(keyLight, 0.45, 0xffe066));
debugRoot.add(new THREE.DirectionalLightHelper(rimLight, 0.38, 0xb794f6));
const glowPointHelper = new THREE.PointLightHelper(glowLight, 0.2);
debugRoot.add(glowPointHelper);

let ambientHelperLogged = false;
const guiState = { showDebugHelpers: false };
gui
	.add(guiState, 'showDebugHelpers')
	.name('Debug helpers')
	.onChange((value) => {
		debugRoot.visible = value;
		if (value && !ambientHelperLogged) {
			ambientHelperLogged = true;
			console.info('[DEBUG] AmbientLight has no Three.js helper (no direction).', ambientLight);
		}
	});

const controls = new OrbitControls(perspectiveCamera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

matchOrthoFrustumToPerspective(orthographicCamera, perspectiveCamera, controls.target);

const viewGui = { camera: 'Perspective' };
gui
	.add(viewGui, 'camera', ['Perspective', 'Orthographic'])
	.name('Type de camera')
	.onChange((mode) => {
		const src = controls.object;
		if (mode === 'Orthographic') {
			syncCameraPose(orthographicCamera, src);
			matchOrthoFrustumToPerspective(orthographicCamera, perspectiveCamera, controls.target);
			controls.object = orthographicCamera;
		} else {
			syncCameraPose(perspectiveCamera, src);
			controls.object = perspectiveCamera;
			perspectiveCamera.updateProjectionMatrix();
		}
	});

const modelDir = './models/';
const mtlLoader = new MTLLoader();
mtlLoader.setPath(modelDir);
mtlLoader.load(
	'Logo_du_Pass_Culture_Mesh.mtl',
	(materials) => {
		materials.preload();
		const objLoader = new OBJLoader();
		objLoader.setMaterials(materials);
		objLoader.setPath(modelDir);
		objLoader.load(
			'Logo_du_Pass_Culture_Mesh.obj',
			(object) => {
				// MTL has Kd 0,0,0 and no maps — use lit plastic that reads on screen.
				const logoMaterial = new THREE.MeshStandardMaterial({
					color: 0x7a2d6e,
					metalness: 0.06,
					roughness: 0.38,
					emissive: new THREE.Color(0x241038),
					emissiveIntensity: 0.72,
					side: THREE.DoubleSide,
				});
				object.traverse((child) => {
					if (child.isMesh) {
						child.material = logoMaterial;
					}
				});

				const bounds = new THREE.Box3().setFromObject(object);
				const center = new THREE.Vector3();
				bounds.getCenter(center);
				object.position.sub(center);

				const size = new THREE.Vector3();
				bounds.getSize(size);
				const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
				object.scale.setScalar(1.2 / maxDim);

				scene.add(object);

				const box = new THREE.BoxHelper(object, 0x00e5ff);
				box.name = 'debug_logo_bounds';
				debugRoot.add(box);

				object.traverse((child) => {
					if (child.isMesh) {
						const normals = new VertexNormalsHelper(child, 0.06, 0x39ff14);
						normals.name = 'debug_logo_normals';
						debugRoot.add(normals);
					}
				});
			},
			undefined,
			(err) => console.error('OBJ load failed:', err)
		);
	},
	undefined,
	(err) => console.error('MTL load failed:', err)
);

function onResize() {
	const w = window.innerWidth;
	const h = window.innerHeight;
	perspectiveCamera.aspect = w / h;
	perspectiveCamera.updateProjectionMatrix();

	const newAspect = w / h;
	const fullH = orthographicCamera.top - orthographicCamera.bottom;
	const halfH = fullH / 2;
	const halfW = halfH * newAspect;
	orthographicCamera.left = -halfW;
	orthographicCamera.right = halfW;
	orthographicCamera.updateProjectionMatrix();

	renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

function tick() {
	requestAnimationFrame(tick);
	stats.begin();
	const tSec = performance.now() * 0.001;
	glowLight.position.x =
		glowMotion.centerX - glowMotion.amplitude * Math.cos(glowMotion.angularSpeed * tSec);
	glowPointHelper.update();
	controls.update();
	renderer.render(scene, controls.object);
	stats.end();
}
tick();
