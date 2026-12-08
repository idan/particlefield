import { FIELD_MAP, FIELDS, defaultParams } from './fields';
import { PALETTES, luminance, randomPalette } from './color';
import { createNoise2D } from './noise';
import {
	chance,
	clamp,
	deriveSeed,
	mulberry32,
	pick,
	pickWeighted,
	randomSeed,
	range,
	type Rng
} from './rng';
import type { ShapeId } from './shapes';
import type { FieldDef, ParamValues } from './types';

export type ColorMode = 'random' | 'value' | 'x' | 'y' | 'radial' | 'size';
export type RotationMode = 'field' | 'random' | 'fixed';
export type BlendMode = 'normal' | 'additive' | 'screen' | 'multiply';
export type LineMode = 'particles' | 'lines' | 'both';

export interface StyleConfig {
	shape: ShapeId;
	filled: boolean;
	strokeWidth: number;
	size: [number, number];
	sizeSkew: number;
	opacity: [number, number];
	opacityBySize: boolean;
	lineLength: number;
	rotationMode: RotationMode;
	rotation: number;
	rotationJitter: number;
	accentShape: ShapeId | 'none';
	accentAmount: number;
	accentScale: number;
	glow: number;
	glowStrength: number;
	blend: BlendMode;
	edgeFade: number;
	lineMode: LineMode;
	lineWidth: number;
	lineOpacity: number;
}

export interface ColorConfig {
	palette: string;
	background: string;
	transparent: boolean;
	colors: string[];
	mode: ColorMode;
}

export interface CanvasConfig {
	width: number;
	height: number;
	exportScale: number;
}

export interface Config {
	version: 1;
	seed: number;
	field: string;
	fieldParams: Record<string, ParamValues>;
	style: StyleConfig;
	color: ColorConfig;
	canvas: CanvasConfig;
}

export interface Locks {
	field: boolean;
	style: boolean;
	color: boolean;
}

export const COLOR_MODES: { value: ColorMode; label: string }[] = [
	{ value: 'random', label: 'Random from palette' },
	{ value: 'value', label: 'Gradient · field value' },
	{ value: 'x', label: 'Gradient · horizontal' },
	{ value: 'y', label: 'Gradient · vertical' },
	{ value: 'radial', label: 'Gradient · radial' },
	{ value: 'size', label: 'Gradient · size' }
];

export const ROTATION_MODES: { value: RotationMode; label: string }[] = [
	{ value: 'field', label: 'Follow field' },
	{ value: 'random', label: 'Random' },
	{ value: 'fixed', label: 'Fixed' }
];

export const BLEND_MODES: { value: BlendMode; label: string }[] = [
	{ value: 'normal', label: 'Normal' },
	{ value: 'additive', label: 'Additive (light)' },
	{ value: 'screen', label: 'Screen' },
	{ value: 'multiply', label: 'Multiply (ink)' }
];

export const LINE_MODES: { value: LineMode; label: string }[] = [
	{ value: 'particles', label: 'Particles' },
	{ value: 'lines', label: 'Lines' },
	{ value: 'both', label: 'Both' }
];

export const CANVAS_PRESETS = [
	{ label: 'Full HD', width: 1920, height: 1080 },
	{ label: 'QHD', width: 2560, height: 1440 },
	{ label: '4K UHD', width: 3840, height: 2160 },
	{ label: 'Square', width: 1080, height: 1080 },
	{ label: 'Portrait 4:5', width: 1080, height: 1350 },
	{ label: 'Story 9:16', width: 1080, height: 1920 },
	{ label: 'Open Graph', width: 1200, height: 630 },
	{ label: 'Banner 3:1', width: 1500, height: 500 },
	{ label: 'Ultrawide', width: 3440, height: 1440 },
	{ label: 'A4 @150dpi', width: 1240, height: 1754 }
];

export const MAX_POINTS = 80_000;

export function defaultStyle(): StyleConfig {
	return {
		shape: 'circle',
		filled: true,
		strokeWidth: 1,
		size: [0.6, 2.6],
		sizeSkew: 1.6,
		opacity: [0.35, 1],
		opacityBySize: true,
		lineLength: 4,
		rotationMode: 'field',
		rotation: 0,
		rotationJitter: 0,
		accentShape: 'sparkle',
		accentAmount: 0.006,
		accentScale: 2.2,
		glow: 4,
		glowStrength: 0.8,
		blend: 'normal',
		edgeFade: 0,
		lineMode: 'particles',
		lineWidth: 1,
		lineOpacity: 0.4
	};
}

export function defaultConfig(): Config {
	const p = PALETTES[0];
	return {
		version: 1,
		seed: 1337,
		field: 'starfield',
		fieldParams: Object.fromEntries(FIELDS.map((f) => [f.id, defaultParams(f)])),
		style: defaultStyle(),
		color: {
			palette: p.name,
			background: p.background,
			transparent: false,
			colors: [...p.colors],
			mode: 'random'
		},
		canvas: { width: 1920, height: 1080, exportScale: 1 }
	};
}

/** Merge a possibly-stale stored config over fresh defaults so new params always exist. */
export function normalizeConfig(raw: unknown): Config {
	const base = defaultConfig();
	if (!raw || typeof raw !== 'object') return base;
	const c = raw as Partial<Config>;
	const fieldParams: Record<string, ParamValues> = {};
	for (const f of FIELDS)
		fieldParams[f.id] = { ...defaultParams(f), ...(c.fieldParams?.[f.id] ?? {}) };
	return {
		version: 1,
		seed: typeof c.seed === 'number' ? c.seed : base.seed,
		field: c.field && FIELD_MAP[c.field] ? c.field : base.field,
		fieldParams,
		style: { ...base.style, ...(c.style ?? {}) },
		color: { ...base.color, ...(c.color ?? {}) },
		canvas: { ...base.canvas, ...(c.canvas ?? {}) }
	};
}

/* ------------------------------------------------------------------------------------------ */
/* Randomizer                                                                                  */
/* ------------------------------------------------------------------------------------------ */

function snap(v: number, step: number, min: number, max: number) {
	const decimals = (String(step).split('.')[1] ?? '').length;
	const s = Math.round(v / step) * step;
	return Number(Math.min(max, Math.max(min, s)).toFixed(decimals));
}

export function randomizeFieldParams(field: FieldDef, rng: Rng): ParamValues {
	const out: ParamValues = {};
	for (const d of field.params) {
		if (d.type === 'number') {
			const [a, b] = d.random ?? [d.min, d.max];
			out[d.key] = snap(range(rng, a, b), d.step, d.min, d.max);
		} else if (d.type === 'boolean') {
			out[d.key] = chance(rng, d.randomChance ?? 0.5);
		} else {
			out[d.key] = pick(rng, d.options).value;
		}
	}
	return out;
}

export function randomizeColor(rng: Rng): ColorConfig {
	const p = rng() < 0.55 ? pick(rng, PALETTES) : randomPalette(rng);
	return {
		palette: p.name,
		background: p.background,
		transparent: false,
		colors: [...p.colors],
		mode: pickWeighted(rng, [
			['random', 3],
			['value', 3],
			['x', 1],
			['y', 1],
			['radial', 1.2],
			['size', 1]
		] as const)
	};
}

/** Mean distance between particles for a config — lets the randomizer pick sensible sizes. */
export function estimateSpacing(config: Config): number {
	const f = FIELD_MAP[config.field];
	const { width, height } = config.canvas;
	const out = f.generate({
		width,
		height,
		rng: mulberry32(deriveSeed(config.seed, 1)),
		noise: createNoise2D(mulberry32(deriveSeed(config.seed, 2))),
		params: { ...defaultParams(f), ...config.fieldParams[f.id] },
		maxPoints: MAX_POINTS
	});
	return Math.sqrt((width * height) / Math.max(1, out.points.length));
}

export function randomizeStyle(
	rng: Rng,
	field: FieldDef,
	background: string,
	spacing = 20
): StyleConfig {
	const shape = pickWeighted<ShapeId>(rng, [
		['circle', 5],
		['line', 3],
		['sparkle', 1.2],
		['ring', 1],
		['square', 0.7],
		['diamond', 0.7],
		['star', 0.6],
		['triangle', 0.6],
		['cross', 0.5],
		['hexagon', 0.4]
	]);
	// Size particles relative to how densely they're packed, with occasional outliers.
	const fill = pickWeighted(rng, [
		[range(rng, 0.04, 0.12), 3],
		[range(rng, 0.12, 0.3), 4],
		[range(rng, 0.3, 0.6), 1.5]
	] as const);
	const sMax = clamp(spacing * fill, 0.5, 30);
	const sMin = Math.max(0.2, sMax * range(rng, 0.1, 0.7));
	const lineLength = clamp((spacing * range(rng, 0.4, 2)) / (sMin + sMax), 1, 30);
	const oMax = range(rng, 0.65, 1);
	const dark = luminance(background) < 0.5;
	const accent = rng() < 0.25;
	return {
		shape,
		filled: rng() < 0.85,
		strokeWidth: Number(range(rng, 0.5, 2).toFixed(1)),
		size: [round2(sMin), round2(Math.min(sMax, 40))],
		sizeSkew: round2(range(rng, 0.5, 3)),
		opacity: [round2(oMax * range(rng, 0.15, 1)), round2(oMax)],
		opacityBySize: rng() < 0.5,
		lineLength: round2(lineLength),
		rotationMode:
			shape === 'line'
				? pickWeighted(rng, [
						['field', 8],
						['random', 1],
						['fixed', 1]
					] as const)
				: pickWeighted(rng, [
						['field', 5],
						['random', 3],
						['fixed', 2]
					] as const),
		rotation: rng() < 0.5 ? 0 : Math.round(range(rng, -180, 180)),
		rotationJitter: rng() < 0.7 ? 0 : Math.round(range(rng, 0, 40)),
		accentShape: accent ? pick(rng, ['sparkle', 'star', 'ring', 'circle'] as const) : 'none',
		accentAmount: round3(range(rng, 0.003, 0.04)),
		accentScale: round2(range(rng, 1.5, 3.5)),
		glow: rng() < 0.4 ? round2(range(rng, 2, 14)) : 0,
		glowStrength: round2(range(rng, 0.4, 1.2)),
		blend: dark
			? pickWeighted(rng, [
					['normal', 5],
					['additive', 3],
					['screen', 2]
				] as const)
			: pickWeighted(rng, [
					['normal', 7],
					['multiply', 3]
				] as const),
		edgeFade: rng() < 0.3 ? round2(range(rng, 0.05, 0.35)) : 0,
		lineMode: field.supportsPaths
			? pickWeighted(rng, [
					['particles', 5],
					['lines', 2.5],
					['both', 2.5]
				] as const)
			: 'particles',
		lineWidth: round2(range(rng, 0.5, 2.5)),
		lineOpacity: round2(range(rng, 0.15, 0.8))
	};
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export type RandomizeScope = 'all' | 'field' | 'style' | 'color';

/** Returns a new config, randomizing the requested scope (respecting locks for 'all'). */
export function randomizeConfig(config: Config, scope: RandomizeScope, locks: Locks): Config {
	const rng = mulberry32(randomSeed());
	const next: Config = structuredClone(config);
	next.seed = randomSeed();

	const doField = scope === 'field' || (scope === 'all' && !locks.field);
	const doColor = scope === 'color' || (scope === 'all' && !locks.color);
	const doStyle = scope === 'style' || (scope === 'all' && !locks.style);

	if (doField) {
		if (scope === 'all') next.field = pick(rng, FIELDS).id;
		const f = FIELD_MAP[next.field];
		next.fieldParams[f.id] = randomizeFieldParams(f, rng);
	}
	if (doColor) next.color = randomizeColor(rng);
	if (doStyle) {
		next.style = randomizeStyle(
			rng,
			FIELD_MAP[next.field],
			next.color.background,
			estimateSpacing(next)
		);
	}
	return next;
}
