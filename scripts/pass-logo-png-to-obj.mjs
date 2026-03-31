#!/usr/bin/env node
/**
 * Wavefront OBJ from PNG alpha: undulating top + flat bottom + side walls
 * (bbox perimeter + alpha silhouette). Raster approximation, not vector paths.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const DEFAULT_INPUT = path.join(
	repoRoot,
	'demos/three-culture/images/Logo_du_Pass_Culture.png'
);
const DEFAULT_OUTPUT = path.join(
	repoRoot,
	'demos/three-culture/models/Logo_du_Pass_Culture_relief.obj'
);

function parseArgs(argv) {
	let input = DEFAULT_INPUT;
	let output = DEFAULT_OUTPUT;
	let maxEdge = 160;
	let extrude = 0.12;
	let thickness = 0.16;
	let alphaThreshold = 0.5;
	let surfaceOnly = false;
	for (let i = 2; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--in' && argv[i + 1]) input = path.resolve(argv[++i]);
		else if (a === '--out' && argv[i + 1]) output = path.resolve(argv[++i]);
		else if (a === '--max-edge' && argv[i + 1]) maxEdge = Math.max(8, Number(argv[++i]) | 0);
		else if (a === '--extrude' && argv[i + 1]) extrude = Number(argv[++i]);
		else if (a === '--thickness' && argv[i + 1]) thickness = Math.max(0, Number(argv[++i]));
		else if (a === '--alpha' && argv[i + 1]) alphaThreshold = Number(argv[++i]);
		else if (a === '--surface-only') surfaceOnly = true;
	}
	return { input, output, maxEdge, extrude, thickness, alphaThreshold, surfaceOnly };
}

function sampleAlpha(data, width, height, u, v) {
	const ix = Math.min(width - 1, Math.max(0, Math.round(u * (width - 1))));
	const iy = Math.min(height - 1, Math.max(0, Math.round(v * (height - 1))));
	const idx = (iy * width + ix) * 4;
	return data[idx + 3] / 255;
}

function gridDims(imgW, imgH, maxEdge) {
	const aspect = imgW / imgH;
	let cols, rows;
	if (imgW >= imgH) {
		cols = maxEdge;
		rows = Math.max(2, Math.round(maxEdge / aspect));
	} else {
		rows = maxEdge;
		cols = Math.max(2, Math.round(maxEdge * aspect));
	}
	return { cols, rows, aspect };
}

function idx(i, j, w) {
	return j * (w + 1) + i;
}

/** Vector from vertex iFrom to iTo */
function sub3(positions, iFrom, iTo) {
	const oa = iFrom * 3;
	const ob = iTo * 3;
	return [
		positions[ob] - positions[oa],
		positions[ob + 1] - positions[oa + 1],
		positions[ob + 2] - positions[oa + 2],
	];
}

function cross3(u, v) {
	return [
		u[1] * v[2] - u[2] * v[1],
		u[2] * v[0] - u[0] * v[2],
		u[0] * v[1] - u[1] * v[0],
	];
}

function dot3(a, b) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function mid3(positions, i, j, k) {
	const oi = i * 3;
	const oj = j * 3;
	const ok = k * 3;
	return [
		(positions[oi] + positions[oj] + positions[ok]) / 3,
		(positions[oi + 1] + positions[oj + 1] + positions[ok + 1]) / 3,
		(positions[oi + 2] + positions[oj + 2] + positions[ok + 2]) / 3,
	];
}

function buildSurfaceOnly({ w, h, aspect, extrude, sample }) {
	const heightWorld = 1;
	const widthWorld = aspect * heightWorld;
	const positions = [];
	const normals = [];

	for (let j = 0; j <= h; j++) {
		for (let i = 0; i <= w; i++) {
			const u = i / w;
			const v = j / h;
			const a = sample(u, v);
			const x = (u - 0.5) * widthWorld;
			const y = (0.5 - v) * heightWorld;
			const z = extrude * a;
			positions.push(x, y, z);
		}
	}

	for (let j = 0; j <= h; j++) {
		for (let i = 0; i <= w; i++) {
			const getP = (ci, cj) => {
				const ii = Math.min(w, Math.max(0, ci));
				const jj = Math.min(h, Math.max(0, cj));
				const k = idx(ii, jj, w) * 3;
				return [positions[k], positions[k + 1], positions[k + 2]];
			};
			const pu0 = getP(i + 1, j);
			const pu1 = getP(i - 1, j);
			const pv0 = getP(i, j + 1);
			const pv1 = getP(i, j - 1);
			const tu = [pu0[0] - pu1[0], pu0[1] - pu1[1], pu0[2] - pu1[2]];
			const tv = [pv0[0] - pv1[0], pv0[1] - pv1[1], pv0[2] - pv1[2]];
			let nx = tu[1] * tv[2] - tu[2] * tv[1];
			let ny = tu[2] * tv[0] - tu[0] * tv[2];
			let nz = tu[0] * tv[1] - tu[1] * tv[0];
			const len = Math.hypot(nx, ny, nz) || 1;
			normals.push(nx / len, ny / len, nz / len);
		}
	}

	const faces = [];
	for (let j = 0; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const a = idx(i, j, w) + 1;
			const b = idx(i + 1, j, w) + 1;
			const c = idx(i + 1, j + 1, w) + 1;
			const d = idx(i, j + 1, w) + 1;
			faces.push([a, b, c], [a, c, d]);
		}
	}
	return { positions, normals, faces };
}

/**
 * @param {number[]} positions — top then bottom vertices, length 6N
 * @param {number[][]} faces — triangle vertex indices 0-based
 */
function computeVertexNormals(positions, faces) {
	const nVert = positions.length / 3;
	const acc = Array.from({ length: nVert }, () => [0, 0, 0]);

	for (const [ia, ib, ic] of faces) {
		const e1 = sub3(positions, ia, ib);
		const e2 = sub3(positions, ia, ic);
		const n = cross3(e1, e2);
		for (const k of [ia, ib, ic]) {
			acc[k][0] += n[0];
			acc[k][1] += n[1];
			acc[k][2] += n[2];
		}
	}

	const normals = [];
	for (let i = 0; i < nVert; i++) {
		const [nx, ny, nz] = acc[i];
		const len = Math.hypot(nx, ny, nz) || 1;
		normals.push(nx / len, ny / len, nz / len);
	}
	return normals;
}

function addWallQuad(faces, vinT, voutT, N, positions, centroidTop) {
	const vinB = vinT + N;
	const voutB = voutT + N;
	const e1 = sub3(positions, vinT, voutT);
	const e2 = sub3(positions, vinT, vinB);
	let n = cross3(e1, e2);
	const mid = mid3(positions, vinT, voutT, voutB);
	const toCentroid = [
		centroidTop[0] - mid[0],
		centroidTop[1] - mid[1],
		centroidTop[2] - mid[2],
	];
	if (dot3(n, toCentroid) > 0) {
		faces.push([vinT, voutB, voutT], [vinT, vinB, voutB]);
	} else {
		faces.push([vinT, voutT, voutB], [vinT, voutB, vinB]);
	}
}

function buildSolidMesh({ w, h, aspect, extrude, thickness, alphaThreshold, sample }) {
	const heightWorld = 1;
	const widthWorld = aspect * heightWorld;
	const alphas = [];
	const topPositions = [];

	for (let j = 0; j <= h; j++) {
		for (let i = 0; i <= w; i++) {
			const u = i / w;
			const v = j / h;
			const a = sample(u, v);
			alphas.push(a);
			const x = (u - 0.5) * widthWorld;
			const y = (0.5 - v) * heightWorld;
			const z = extrude * a;
			topPositions.push(x, y, z);
		}
	}

	const N = (w + 1) * (h + 1);
	const zBottom = -thickness;
	const positions = [...topPositions];
	for (let k = 0; k < N; k++) {
		positions.push(topPositions[k * 3], topPositions[k * 3 + 1], zBottom);
	}

	let sx = 0;
	let sy = 0;
	let sz = 0;
	let nIn = 0;
	for (let k = 0; k < N; k++) {
		if (alphas[k] >= alphaThreshold) {
			sx += topPositions[k * 3];
			sy += topPositions[k * 3 + 1];
			sz += topPositions[k * 3 + 2];
			nIn++;
		}
	}
	const centroidTop =
		nIn > 0 ? [sx / nIn, sy / nIn, sz / nIn] : [0, 0, extrude * 0.5];

	const faces = [];

	for (let j = 0; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const a = idx(i, j, w);
			const b = idx(i + 1, j, w);
			const c = idx(i + 1, j + 1, w);
			const d = idx(i, j + 1, w);
			faces.push([a, b, c], [a, c, d]);
		}
	}

	for (let j = 0; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const a = idx(i, j, w) + N;
			const b = idx(i + 1, j, w) + N;
			const c = idx(i + 1, j + 1, w) + N;
			const d = idx(i, j + 1, w) + N;
			faces.push([a, d, c], [a, c, b]);
		}
	}

	const inside = (k) => alphas[k] >= alphaThreshold;

	// Interior horizontal edges only (j=0 and j=h are bbox top/bottom)
	for (let j = 1; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const i0 = idx(i, j, w);
			const i1 = idx(i + 1, j, w);
			if (inside(i0) === inside(i1)) continue;
			const vinT = inside(i0) ? i0 : i1;
			const voutT = inside(i0) ? i1 : i0;
			addWallQuad(faces, vinT, voutT, N, positions, centroidTop);
		}
	}

	// Interior vertical edges only (i=0 and i=w are bbox left/right)
	for (let i = 1; i < w; i++) {
		for (let j = 0; j < h; j++) {
			const i0 = idx(i, j, w);
			const i1 = idx(i, j + 1, w);
			if (inside(i0) === inside(i1)) continue;
			const vinT = inside(i0) ? i0 : i1;
			const voutT = inside(i0) ? i1 : i0;
			addWallQuad(faces, vinT, voutT, N, positions, centroidTop);
		}
	}

	for (let j = 0; j < h; j++) {
		const a = idx(0, j, w);
		const b = idx(0, j + 1, w);
		addWallQuad(faces, a, b, N, positions, [-1e6, centroidTop[1], centroidTop[2]]);
	}
	for (let j = 0; j < h; j++) {
		const a = idx(w, j + 1, w);
		const b = idx(w, j, w);
		addWallQuad(faces, a, b, N, positions, [1e6, centroidTop[1], centroidTop[2]]);
	}
	// j=0 is max world Y; outward is +Y
	for (let i = 0; i < w; i++) {
		const a = idx(i + 1, 0, w);
		const b = idx(i, 0, w);
		addWallQuad(faces, a, b, N, positions, [centroidTop[0], 1e6, centroidTop[2]]);
	}
	// j=h is min world Y; outward is -Y
	for (let i = 0; i < w; i++) {
		const a = idx(i, h, w);
		const b = idx(i + 1, h, w);
		addWallQuad(faces, a, b, N, positions, [centroidTop[0], -1e6, centroidTop[2]]);
	}

	const normals = computeVertexNormals(positions, faces);
	const facesOneBased = faces.map(([a, b, c]) => [a + 1, b + 1, c + 1]);
	return { positions, normals, faces: facesOneBased };
}

function writeObj(outPath, { positions, normals, faces }) {
	const lines = [
		'# Generated by scripts/pass-logo-png-to-obj.mjs',
		'# Solid: top from alpha height, bottom z = -thickness, walls (silhouette + bbox)',
		'o pass_culture_logo_solid',
		's 1',
	];
	for (let i = 0; i < positions.length; i += 3) {
		lines.push(
			`v ${positions[i].toFixed(6)} ${positions[i + 1].toFixed(6)} ${positions[i + 2].toFixed(6)}`
		);
	}
	for (let i = 0; i < normals.length; i += 3) {
		lines.push(
			`vn ${normals[i].toFixed(6)} ${normals[i + 1].toFixed(6)} ${normals[i + 2].toFixed(6)}`
		);
	}
	for (const tri of faces) {
		const [a, b, c] = tri;
		lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
	}
	fs.mkdirSync(path.dirname(outPath), { recursive: true });
	fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
}

const {
	input,
	output,
	maxEdge,
	extrude,
	thickness,
	alphaThreshold,
	surfaceOnly,
} = parseArgs(process.argv);
const buf = fs.readFileSync(input);
const png = PNG.sync.read(buf);
const { width, height, data } = png;
const { cols, rows, aspect } = gridDims(width, height, maxEdge);
const w = cols;
const h = rows;
const sample = (u, v) => sampleAlpha(data, width, height, u, v);

let mesh;
if (surfaceOnly) {
	mesh = buildSurfaceOnly({ w, h, aspect, extrude, sample });
} else {
	mesh = buildSolidMesh({
		w,
		h,
		aspect,
		extrude,
		thickness,
		alphaThreshold,
		sample,
	});
}
writeObj(output, mesh);
console.log(
	surfaceOnly
		? `Wrote ${output} (surface only, ${cols}×${rows} quads, extrude=${extrude})`
		: `Wrote ${output} (solid, thickness=${thickness}, ${mesh.faces.length} tris, extrude=${extrude})`
);
