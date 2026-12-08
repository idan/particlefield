import type { Rng } from './rng';

/** Seeded 2D simplex noise returning values roughly in [-1, 1]. */
export type Noise2D = (x: number, y: number) => number;

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GX = [1, -1, 1, -1, 1, -1, 0, 0];
const GY = [1, 1, -1, -1, 0, 0, 1, -1];

export function createNoise2D(rng: Rng): Noise2D {
	const p = new Uint8Array(256);
	for (let i = 0; i < 256; i++) p[i] = i;
	for (let i = 255; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		const t = p[i];
		p[i] = p[j];
		p[j] = t;
	}
	const perm = new Uint8Array(512);
	for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

	return (x, y) => {
		const s = (x + y) * F2;
		const i = Math.floor(x + s);
		const j = Math.floor(y + s);
		const t = (i + j) * G2;
		const x0 = x - (i - t);
		const y0 = y - (j - t);
		const i1 = x0 > y0 ? 1 : 0;
		const j1 = x0 > y0 ? 0 : 1;
		const x1 = x0 - i1 + G2;
		const y1 = y0 - j1 + G2;
		const x2 = x0 - 1 + 2 * G2;
		const y2 = y0 - 1 + 2 * G2;
		const ii = i & 255;
		const jj = j & 255;
		let n = 0;

		let t0 = 0.5 - x0 * x0 - y0 * y0;
		if (t0 > 0) {
			const g = perm[ii + perm[jj]] & 7;
			t0 *= t0;
			n += t0 * t0 * (GX[g] * x0 + GY[g] * y0);
		}
		let t1 = 0.5 - x1 * x1 - y1 * y1;
		if (t1 > 0) {
			const g = perm[ii + i1 + perm[jj + j1]] & 7;
			t1 *= t1;
			n += t1 * t1 * (GX[g] * x1 + GY[g] * y1);
		}
		let t2 = 0.5 - x2 * x2 - y2 * y2;
		if (t2 > 0) {
			const g = perm[ii + 1 + perm[jj + 1]] & 7;
			t2 *= t2;
			n += t2 * t2 * (GX[g] * x2 + GY[g] * y2);
		}
		return Math.max(-1, Math.min(1, 70 * n));
	};
}

/** Fractal Brownian motion over a noise function, normalised to roughly [-1, 1]. */
export function fbm(noise: Noise2D, x: number, y: number, octaves = 3, lacunarity = 2, gain = 0.5) {
	let amp = 1;
	let freq = 1;
	let sum = 0;
	let norm = 0;
	for (let o = 0; o < octaves; o++) {
		sum += amp * noise(x * freq + o * 17.3, y * freq - o * 9.1);
		norm += amp;
		amp *= gain;
		freq *= lacunarity;
	}
	return sum / norm;
}
