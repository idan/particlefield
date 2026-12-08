/** Seeded pseudo-random utilities. Everything procedural flows from a single numeric seed. */

export type Rng = () => number;

/** mulberry32 — tiny, fast, good-enough PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): Rng {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Derive an independent sub-seed so separate stages (positions, styling…) don't disturb each other. */
export function deriveSeed(seed: number, stream: number): number {
	let h = (seed ^ Math.imul(stream + 0x9e3779b9, 0x85ebca6b)) >>> 0;
	h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
	h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
	return (h ^ (h >>> 16)) >>> 0;
}

export function randomSeed(): number {
	return Math.floor(Math.random() * 1_000_000_000);
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (e0: number, e1: number, x: number) => {
	const t = clamp((x - e0) / (e1 - e0), 0, 1);
	return t * t * (3 - 2 * t);
};

export const range = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
export const rangeInt = (rng: Rng, a: number, b: number) => Math.floor(a + (b - a + 1) * rng());
export const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
export const chance = (rng: Rng, p: number) => rng() < p;

/** Standard normal sample (Box–Muller). */
export function gaussian(rng: Rng): number {
	let u = 0;
	while (u === 0) u = rng();
	const v = rng();
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Weighted pick: weights need not be normalised. */
export function pickWeighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
	const total = items.reduce((s, [, w]) => s + w, 0);
	let r = rng() * total;
	for (const [item, w] of items) {
		r -= w;
		if (r <= 0) return item;
	}
	return items[items.length - 1][0];
}
