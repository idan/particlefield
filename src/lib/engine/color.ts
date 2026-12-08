import { clamp, pick, range, type Rng } from './rng';

type RGB = [number, number, number];
type Lab = [number, number, number];

export function hexToRgb(hex: string): RGB {
	let h = hex.replace('#', '').trim();
	if (h.length === 3) h = h.replace(/./g, (c) => c + c);
	const n = parseInt(h.slice(0, 6), 16) || 0;
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
	const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
	return `#${to(r)}${to(g)}${to(b)}`;
}

const toLinear = (c: number) => {
	c /= 255;
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const fromLinear = (c: number) =>
	255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055);

function rgbToOklab([r, g, b]: RGB): Lab {
	const lr = toLinear(r);
	const lg = toLinear(g);
	const lb = toLinear(b);
	const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
	const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
	const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	];
}

function oklabToRgb([L, a, b]: Lab): RGB {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
	];
}

export function oklch(L: number, C: number, hDeg: number): string {
	const h = (hDeg * Math.PI) / 180;
	// Reduce chroma until the colour fits in sRGB gamut.
	let c = C;
	for (let i = 0; i < 12; i++) {
		const rgb = oklabToRgb([L, c * Math.cos(h), c * Math.sin(h)]);
		if (rgb.every((v) => v >= -0.5 && v <= 255.5)) return rgbToHex(rgb);
		c *= 0.85;
	}
	return rgbToHex(oklabToRgb([L, c * Math.cos(h), c * Math.sin(h)]));
}

/** Builds a fast gradient sampler over a list of colours (perceptual OKLab interpolation). */
export function createGradient(colors: string[], steps = 256): (t: number) => string {
	if (colors.length === 0) return () => '#ffffff';
	if (colors.length === 1) return () => colors[0];
	const labs = colors.map((c) => rgbToOklab(hexToRgb(c)));
	const lut: string[] = [];
	for (let i = 0; i < steps; i++) {
		const t = (i / (steps - 1)) * (labs.length - 1);
		const k = Math.min(Math.floor(t), labs.length - 2);
		const f = t - k;
		const a = labs[k];
		const b = labs[k + 1];
		lut.push(
			rgbToHex(
				oklabToRgb([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])
			)
		);
	}
	return (t) => lut[Math.round(clamp(t, 0, 1) * (steps - 1))];
}

export function luminance(hex: string): number {
	return rgbToOklab(hexToRgb(hex))[0];
}

export interface Palette {
	name: string;
	background: string;
	colors: string[];
}

export const PALETTES: Palette[] = [
	{
		name: 'Midnight Stars',
		background: '#05060f',
		colors: ['#ffffff', '#cfe0ff', '#ffe8c2', '#9fb8ff']
	},
	{ name: 'Aurora', background: '#03121a', colors: ['#3cffb4', '#1fd1f9', '#7b61ff', '#d6fff0'] },
	{ name: 'Ember', background: '#110705', colors: ['#ff6b35', '#f7c548', '#ff2e00', '#ffe8d6'] },
	{
		name: 'Deep Ocean',
		background: '#021526',
		colors: ['#03346e', '#6eacda', '#e2e2b6', '#ffffff']
	},
	{
		name: 'Neon Nights',
		background: '#0a0014',
		colors: ['#ff00e5', '#00f0ff', '#faff00', '#7b2cff']
	},
	{
		name: 'Sunset',
		background: '#1b0a2a',
		colors: ['#ff7b54', '#ffb26b', '#ffd56b', '#e84a5f', '#c06c84']
	},
	{
		name: 'Forest Floor',
		background: '#0d1f16',
		colors: ['#a7c957', '#6a994e', '#f2e8cf', '#bc4749']
	},
	{
		name: 'Nebula',
		background: '#08030f',
		colors: ['#5b2a86', '#9a48d0', '#e26d5c', '#ffe1a8', '#86e7ff']
	},
	{
		name: 'Gold Leaf',
		background: '#0e0c08',
		colors: ['#d4af37', '#f5e6a8', '#a67c00', '#fff8e1']
	},
	{ name: 'Mono Night', background: '#000000', colors: ['#ffffff'] },
	{ name: 'Ink on Paper', background: '#f4f1ea', colors: ['#141414', '#3a3a3a', '#6b6b6b'] },
	{ name: 'Sakura', background: '#fff5f7', colors: ['#ff8fab', '#fb6f92', '#ffc2d1', '#c9184a'] },
	{
		name: 'Desert Dune',
		background: '#f2e3c9',
		colors: ['#c1666b', '#d4b483', '#48a9a6', '#4357ad']
	},
	{ name: 'Glacier', background: '#eaf2f8', colors: ['#0b3c5d', '#328cc1', '#1d2731', '#8fc1e3'] },
	{
		name: 'Risograph',
		background: '#f7f3e8',
		colors: ['#ff48b0', '#0078bf', '#ffe800', '#00a95c']
	},
	{ name: 'Blueprint', background: '#0d3b66', colors: ['#ffffff', '#cde7ff', '#8ecae6'] }
];

/** Generates a random harmonious palette in OKLCH space. */
export function randomPalette(rng: Rng): Palette {
	const dark = rng() < 0.72;
	const hue = rng() * 360;
	const scheme = pick(rng, ['analogous', 'complementary', 'triadic', 'mono', 'split'] as const);
	const offsets: Record<typeof scheme, number[]> = {
		analogous: [0, 25, 50, -25],
		complementary: [0, 180, 15, 195],
		triadic: [0, 120, 240],
		mono: [0, 0, 0, 0],
		split: [0, 150, 210]
	};
	const hues = offsets[scheme].map((o) => hue + o + range(rng, -8, 8));
	const n = Math.max(2, Math.min(hues.length, 2 + Math.floor(rng() * 4)));
	const colors: string[] = [];
	for (let i = 0; i < n; i++) {
		const L = dark ? range(rng, 0.62, 0.97) : range(rng, 0.25, 0.65);
		const C = scheme === 'mono' ? range(rng, 0.03, 0.16) : range(rng, 0.08, 0.22);
		colors.push(oklch(L, C, hues[i % hues.length]));
	}
	const bgHue = hue + (rng() < 0.5 ? 180 : 0);
	const background = dark
		? oklch(range(rng, 0.08, 0.2), range(rng, 0.01, 0.06), bgHue)
		: oklch(range(rng, 0.93, 0.98), range(rng, 0.005, 0.03), bgHue);
	return { name: 'Generated', background, colors };
}
