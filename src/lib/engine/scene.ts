import { createGradient } from './color';
import { MAX_POINTS, type BlendMode, type Config } from './config';
import { FIELD_MAP, FIELDS, defaultParams } from './fields';
import { createNoise2D } from './noise';
import { deriveSeed, lerp, mulberry32, smoothstep } from './rng';
import type { ShapeId } from './shapes';

export interface SceneParticle {
	x: number;
	y: number;
	size: number;
	angle: number;
	color: string;
	alpha: number;
	shape: ShapeId;
}

export interface ScenePath {
	points: number[];
	color: string;
	alpha: number;
	closed?: boolean;
}

export interface Scene {
	width: number;
	height: number;
	background: string | null;
	particles: SceneParticle[];
	paths: ScenePath[];
	filled: boolean;
	strokeWidth: number;
	lineLength: number;
	lineWidth: number;
	glow: number;
	glowStrength: number;
	blend: BlendMode;
	buildMs: number;
}

const DEG = Math.PI / 180;

/** Turns a config into a fully-resolved, renderer-agnostic list of drawable primitives. */
export function buildScene(config: Config): Scene {
	const t0 = performance.now();
	const { width, height } = config.canvas;
	const field = FIELD_MAP[config.field] ?? FIELDS[0];
	const params = { ...defaultParams(field), ...config.fieldParams[field.id] };
	const out = field.generate({
		width,
		height,
		rng: mulberry32(deriveSeed(config.seed, 1)),
		noise: createNoise2D(mulberry32(deriveSeed(config.seed, 2))),
		params,
		maxPoints: MAX_POINTS
	});

	const s = config.style;
	const c = config.color;
	const colors = c.colors.length ? c.colors : ['#ffffff'];
	const grad = createGradient(colors);
	const srng = mulberry32(deriveSeed(config.seed, 3));
	const hasPaths = !!field.supportsPaths && !!out.paths?.length;
	const showParticles = !hasPaths || s.lineMode !== 'lines';
	const showPaths = hasPaths && s.lineMode !== 'particles';

	const [sMin, sMax] = s.size;
	const [oMin, oMax] = s.opacity;
	const fade = (s.edgeFade * Math.min(width, height)) / 2;
	const cx = width / 2;
	const cy = height / 2;
	const maxR = Math.hypot(cx, cy);
	const rot = s.rotation * DEG;
	const jitter = s.rotationJitter * DEG;

	const colorAt = (x: number, y: number, value: number | undefined, sizeT: number, u: number) => {
		switch (c.mode) {
			case 'random':
				return colors[Math.floor(u * colors.length) % colors.length];
			case 'value':
				return grad(value ?? u);
			case 'x':
				return grad(x / width);
			case 'y':
				return grad(y / height);
			case 'radial':
				return grad(Math.hypot(x - cx, y - cy) / maxR);
			case 'size':
				return grad(sizeT);
		}
	};

	const particles: SceneParticle[] = [];
	const accents: SceneParticle[] = [];
	if (showParticles) {
		for (const p of out.points) {
			// Always draw the same number of randoms per point so tweaking one style
			// parameter never reshuffles the others.
			const u1 = srng();
			const u2 = srng();
			const u3 = srng();
			const u4 = srng();
			const u5 = srng();
			const t = p.weight ?? u1;
			const st = Math.pow(t, s.sizeSkew);
			let size = lerp(sMin, sMax, st);
			let alpha = lerp(oMin, oMax, s.opacityBySize ? st : u2);
			if (fade > 0) alpha *= smoothstep(0, fade, Math.min(p.x, width - p.x, p.y, height - p.y));
			if (alpha <= 0.003 || size <= 0.02) continue;

			let angle =
				s.rotationMode === 'field'
					? (p.angle ?? u4 * Math.PI * 2)
					: s.rotationMode === 'random'
						? u4 * Math.PI * 2
						: 0;
			angle += rot + (u5 - 0.5) * jitter;

			const isAccent = s.accentShape !== 'none' && t >= 1 - s.accentAmount;
			if (isAccent) size *= s.accentScale;
			const particle: SceneParticle = {
				x: p.x,
				y: p.y,
				size,
				angle,
				alpha,
				color: colorAt(p.x, p.y, p.value, st, u3),
				shape: isAccent ? (s.accentShape as ShapeId) : s.shape
			};
			(isAccent ? accents : particles).push(particle);
		}
	}
	// Accents (bright stars etc.) always sit on top.
	for (const a of accents) particles.push(a);

	const paths: ScenePath[] = [];
	if (showPaths && out.paths) {
		const prng = mulberry32(deriveSeed(config.seed, 4));
		for (const path of out.paths) {
			const mid = Math.floor(path.points.length / 4) * 2;
			paths.push({
				points: path.points,
				closed: path.closed,
				alpha: s.lineOpacity,
				color: colorAt(path.points[mid], path.points[mid + 1], path.value, path.value, prng())
			});
		}
	}

	return {
		width,
		height,
		background: c.transparent ? null : c.background,
		particles,
		paths,
		filled: s.filled,
		strokeWidth: s.strokeWidth,
		lineLength: s.lineLength,
		lineWidth: s.lineWidth,
		glow: s.glow,
		glowStrength: s.glowStrength,
		blend: s.blend,
		buildMs: performance.now() - t0
	};
}
