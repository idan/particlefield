import { fbm, type Noise2D } from './noise';
import { clamp, gaussian, lerp, smoothstep } from './rng';
import type {
	FieldContext,
	FieldDef,
	FieldOutput,
	FieldPath,
	FieldPoint,
	NumberParam,
	ParamDef,
	ParamValues
} from './types';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const num = (p: ParamValues, k: string) => Number(p[k]);
const bool = (p: ParamValues, k: string) => Boolean(p[k]);
const str = (p: ParamValues, k: string) => String(p[k]);
const inside = (x: number, y: number, w: number, h: number, m = 0) =>
	x >= -m && y >= -m && x <= w + m && y <= h + m;

/* ------------------------------------------------------------------------------------------ */
/* Shared parameter builders                                                                   */
/* ------------------------------------------------------------------------------------------ */

function n(
	key: string,
	label: string,
	min: number,
	max: number,
	step: number,
	def: number,
	extra: Partial<NumberParam> = {}
): NumberParam {
	return { type: 'number', key, label, min, max, step, default: def, ...extra };
}

const countParam = (def: number, random: [number, number], max = 30000, label = 'Particles') =>
	n('count', label, 50, max, 50, def, { random });

const noiseScaleParam = (def = 500, random: [number, number] = [150, 1200]) =>
	n('featureSize', 'Noise scale', 20, 3000, 10, def, {
		random,
		unit: 'px',
		hint: 'Size of the underlying noise features'
	});

const centerParams = (): ParamDef[] => [
	n('centerX', 'Center X', 0, 1, 0.01, 0.5, { random: [0.25, 0.75] }),
	n('centerY', 'Center Y', 0, 1, 0.01, 0.5, { random: [0.25, 0.75] })
];

const rotationParam = (def = 0) => n('rotation', 'Rotation', -180, 180, 1, def, { unit: '°' });

/** Value in [0,1] from noise, offset so it is decorrelated from angle noise. */
const noiseValue = (noise: Noise2D, x: number, y: number, fs: number) =>
	clamp((fbm(noise, x / fs + 31.7, y / fs - 11.3, 2) + 1) / 2, 0, 1);
const noiseAngle = (noise: Noise2D, x: number, y: number, fs: number) =>
	noise(x / fs + 73.1, y / fs + 19.4) * TAU;

/* ------------------------------------------------------------------------------------------ */
/* Vector-field tracer — shared by flow, vortex and magnetic fields                             */
/* ------------------------------------------------------------------------------------------ */

const isStreamlines = (v: ParamValues) => v.layout !== 'scatter';

function tracerParams(defaults: {
	count: number;
	steps: number;
	stepLength: number;
	spacing: number;
	randomCount?: [number, number];
	randomSteps?: [number, number];
}): ParamDef[] {
	const when = isStreamlines;
	return [
		{
			type: 'select',
			key: 'layout',
			label: 'Layout',
			options: [
				{ value: 'streamlines', label: 'Streamlines' },
				{ value: 'scatter', label: 'Scatter (iron filings)' }
			],
			default: 'streamlines',
			hint: 'Trace particles along the field, or scatter them and orient by the field'
		},
		n('count', 'Seeds / particles', 20, 30000, 10, defaults.count, {
			random: defaults.randomCount ?? [200, 2500],
			hint: 'Streamline seeds (×4 particles in scatter layout)'
		}),
		{
			...n('steps', 'Trail length', 2, 800, 1, defaults.steps, {
				random: defaults.randomSteps ?? [20, 180],
				unit: 'steps'
			}),
			when
		},
		{
			...n('stepLength', 'Step size', 0.5, 30, 0.5, defaults.stepLength, {
				random: [2, 8],
				unit: 'px'
			}),
			when
		},
		{
			...n('spacing', 'Particle spacing', 1, 30, 1, defaults.spacing, {
				random: [1, 6],
				unit: 'steps',
				hint: 'Emit a particle every N steps along a streamline'
			}),
			when
		},
		{
			type: 'boolean',
			key: 'taper',
			label: 'Taper trails',
			default: false,
			randomChance: 0.4,
			when
		}
	];
}

interface Seed {
	x: number;
	y: number;
	value?: number;
}

function traceVectorField(
	ctx: FieldContext,
	angleAt: (x: number, y: number) => number | null,
	valueAt: (x: number, y: number) => number,
	seeds?: Seed[]
): FieldOutput {
	const { width: w, height: h, rng, params: p, maxPoints } = ctx;
	const points: FieldPoint[] = [];
	const paths: FieldPath[] = [];
	const count = Math.round(num(p, 'count'));

	if (str(p, 'layout') === 'scatter') {
		const total = Math.min(count * 4, maxPoints);
		for (let i = 0; i < total; i++) {
			const x = rng() * w;
			const y = rng() * h;
			const a = angleAt(x, y);
			if (a === null) continue;
			points.push({ x, y, angle: a, value: valueAt(x, y) });
		}
		return { points };
	}

	const steps = Math.round(num(p, 'steps'));
	const step = num(p, 'stepLength');
	const spacing = Math.max(1, Math.round(num(p, 'spacing')));
	const taper = bool(p, 'taper');
	const margin = Math.max(w, h) * 0.05;
	const total = seeds ? seeds.length : count;

	for (let i = 0; i < total && points.length < maxPoints; i++) {
		const seed = seeds?.[i];
		let x = seed ? seed.x : -margin + rng() * (w + margin * 2);
		let y = seed ? seed.y : -margin + rng() * (h + margin * 2);
		const value = seed?.value ?? valueAt(x, y);
		const line: number[] = [x, y];
		for (let s = 0; s < steps; s++) {
			const a = angleAt(x, y);
			if (a === null) break;
			if (s % spacing === 0 && inside(x, y, w, h)) {
				points.push({ x, y, angle: a, value, weight: taper ? 1 - s / steps : undefined });
			}
			x += Math.cos(a) * step;
			y += Math.sin(a) * step;
			line.push(x, y);
			if (!inside(x, y, w, h, margin)) break;
		}
		if (line.length >= 4) paths.push({ points: line, value });
	}
	return { points, paths };
}

/* ------------------------------------------------------------------------------------------ */
/* Field definitions                                                                           */
/* ------------------------------------------------------------------------------------------ */

const random: FieldDef = {
	id: 'random',
	name: 'Random Scatter',
	category: 'Scatter',
	description: 'Uniform random dust, optionally clumped by noise into organic patches.',
	params: [
		countParam(4000, [800, 12000]),
		n('clumping', 'Clumping', 0, 1, 0.01, 0, { random: [0, 0.9] }),
		noiseScaleParam(500)
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const count = Math.min(num(p, 'count'), maxPoints);
		const clump = num(p, 'clumping');
		const fs = num(p, 'featureSize');
		const points: FieldPoint[] = [];
		let attempts = 0;
		while (points.length < count && attempts++ < count * 60) {
			const x = rng() * w;
			const y = rng() * h;
			const v = (fbm(noise, x / fs, y / fs, 3) + 1) / 2;
			if (clump > 0 && rng() > Math.pow(smoothstep(0.25, 0.75, v), clump * 3)) continue;
			points.push({ x, y, value: v, angle: noiseAngle(noise, x, y, fs) });
		}
		return { points };
	}
};

const poisson: FieldDef = {
	id: 'poisson',
	name: 'Blue Noise',
	category: 'Scatter',
	description: 'Poisson-disc sampling — evenly spaced yet natural, like cells or seeds.',
	params: [
		n('spacing', 'Min distance', 3, 120, 0.5, 18, { random: [7, 45], unit: 'px' }),
		noiseScaleParam(600)
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const r = num(p, 'spacing');
		const fs = num(p, 'featureSize');
		const cell = r / Math.SQRT2;
		const gw = Math.ceil(w / cell);
		const gh = Math.ceil(h / cell);
		const grid = new Int32Array(gw * gh).fill(-1);
		const xs: number[] = [];
		const ys: number[] = [];
		const active: number[] = [];
		const add = (x: number, y: number) => {
			const idx = xs.length;
			xs.push(x);
			ys.push(y);
			active.push(idx);
			grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = idx;
		};
		add(rng() * w, rng() * h);
		const r2 = r * r;
		while (active.length && xs.length < maxPoints) {
			const ai = Math.floor(rng() * active.length);
			const i = active[ai];
			let found = false;
			for (let k = 0; k < 30; k++) {
				const a = rng() * TAU;
				const d = r * (1 + rng());
				const x = xs[i] + Math.cos(a) * d;
				const y = ys[i] + Math.sin(a) * d;
				if (x < 0 || y < 0 || x >= w || y >= h) continue;
				const gx = Math.floor(x / cell);
				const gy = Math.floor(y / cell);
				let ok = true;
				for (let yy = Math.max(0, gy - 2); yy <= Math.min(gh - 1, gy + 2) && ok; yy++) {
					for (let xx = Math.max(0, gx - 2); xx <= Math.min(gw - 1, gx + 2); xx++) {
						const j = grid[yy * gw + xx];
						if (j >= 0) {
							const dx = xs[j] - x;
							const dy = ys[j] - y;
							if (dx * dx + dy * dy < r2) {
								ok = false;
								break;
							}
						}
					}
				}
				if (ok) {
					add(x, y);
					found = true;
					break;
				}
			}
			if (!found) {
				active[ai] = active[active.length - 1];
				active.pop();
			}
		}
		return {
			points: xs.map((x, i) => ({
				x,
				y: ys[i],
				value: noiseValue(noise, x, ys[i], fs),
				angle: noiseAngle(noise, x, ys[i], fs)
			}))
		};
	}
};

const grid: FieldDef = {
	id: 'grid',
	name: 'Warped Grid',
	category: 'Scatter',
	description: 'A square or hex lattice, jittered and warped by noise like fabric in the wind.',
	params: [
		n('spacing', 'Spacing', 4, 200, 1, 32, { random: [12, 70], unit: 'px' }),
		{ type: 'boolean', key: 'hex', label: 'Hex lattice', default: false, randomChance: 0.4 },
		n('jitter', 'Jitter', 0, 1, 0.01, 0, { random: [0, 0.5] }),
		n('warp', 'Warp', 0, 300, 1, 0, { random: [0, 120], unit: 'px' }),
		noiseScaleParam(600)
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const sp = num(p, 'spacing');
		const hex = bool(p, 'hex');
		const jitter = num(p, 'jitter');
		const warp = num(p, 'warp');
		const fs = num(p, 'featureSize');
		const sy = hex ? (sp * Math.sqrt(3)) / 2 : sp;
		const cols = Math.floor(w / sp) + 3;
		const rows = Math.floor(h / sy) + 3;
		const x0 = (w - (cols - 1) * sp) / 2;
		const y0 = (h - (rows - 1) * sy) / 2;
		const points: FieldPoint[] = [];
		for (let r = 0; r < rows && points.length < maxPoints; r++) {
			for (let c = 0; c < cols; c++) {
				let x = x0 + c * sp + (hex && r % 2 ? sp / 2 : 0);
				let y = y0 + r * sy;
				const dx = noise(x / fs, y / fs) * warp;
				const dy = noise(x / fs + 100, y / fs + 100) * warp;
				x += dx + (rng() - 0.5) * sp * jitter;
				y += dy + (rng() - 0.5) * sp * jitter;
				if (!inside(x, y, w, h, sp * 0.5)) continue;
				points.push({
					x,
					y,
					value: noiseValue(noise, x, y, fs),
					angle: warp > 0 ? Math.atan2(dy, dx) : noiseAngle(noise, x, y, fs)
				});
			}
		}
		return { points };
	}
};

const starfield: FieldDef = {
	id: 'starfield',
	name: 'Starfield',
	category: 'Scatter',
	description:
		'Stars with a power-law brightness distribution and an optional Milky Way band with dust lanes.',
	params: [
		countParam(6000, [2500, 14000], 40000, 'Stars'),
		n('magnitude', 'Faint-star bias', 1, 12, 0.1, 4, {
			random: [2.5, 7],
			hint: 'Higher = more faint stars and rarer bright ones'
		}),
		n('band', 'Milky Way', 0, 1, 0.01, 0.5, { random: [0, 0.85] }),
		n('bandAngle', 'Band angle', -90, 90, 1, -25, { random: [-60, 60], unit: '°' }),
		n('bandWidth', 'Band width', 0.02, 1, 0.01, 0.25, { random: [0.1, 0.45] }),
		n('dust', 'Dust lanes', 0, 1, 0.01, 0.5, { random: [0, 0.9] }),
		noiseScaleParam(350, [200, 700])
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const count = Math.min(num(p, 'count'), maxPoints);
		const mag = num(p, 'magnitude');
		const band = num(p, 'band');
		const a = num(p, 'bandAngle') * DEG;
		const bw = num(p, 'bandWidth');
		const dust = num(p, 'dust');
		const fs = num(p, 'featureSize');
		const diag = Math.hypot(w, h);
		const ca = Math.cos(a);
		const sa = Math.sin(a);
		const points: FieldPoint[] = [];
		let attempts = 0;
		while (points.length < count && attempts++ < count * 20) {
			let x: number;
			let y: number;
			if (rng() < band) {
				const along = (rng() - 0.5) * diag;
				const across = gaussian(rng) * bw * h * 0.5;
				x = w / 2 + along * ca - across * sa;
				y = h / 2 + along * sa + across * ca;
				if (!inside(x, y, w, h)) continue;
				if (dust > 0) {
					const nv = fbm(noise, x / fs, y / fs, 4);
					if (rng() < dust * smoothstep(0.05, -0.3, nv)) continue;
				}
			} else {
				x = rng() * w;
				y = rng() * h;
			}
			points.push({ x, y, angle: 0, value: rng(), weight: Math.pow(rng(), mag) });
		}
		return { points };
	}
};

const clusters: FieldDef = {
	id: 'clusters',
	name: 'Clusters',
	category: 'Scatter',
	description: 'Gaussian star clusters, nebula knots or seed pods — with optional background dust.',
	params: [
		n('clusters', 'Clusters', 1, 40, 1, 7, { random: [2, 16] }),
		countParam(6000, [1500, 12000]),
		n('spread', 'Spread', 5, 600, 1, 120, { random: [30, 260], unit: 'px' }),
		n('variance', 'Size variance', 0, 1, 0.01, 0.5, { random: [0, 1] }),
		{
			type: 'select',
			key: 'falloff',
			label: 'Falloff',
			options: [
				{ value: 'gaussian', label: 'Gaussian' },
				{ value: 'disc', label: 'Disc' },
				{ value: 'ring', label: 'Ring' }
			],
			default: 'gaussian'
		},
		n('background', 'Background dust', 0, 1, 0.01, 0.15, { random: [0, 0.4] })
	],
	generate({ width: w, height: h, rng, params: p, maxPoints }) {
		const k = Math.max(1, Math.round(num(p, 'clusters')));
		const count = Math.min(num(p, 'count'), maxPoints);
		const spread = num(p, 'spread');
		const variance = num(p, 'variance');
		const falloff = str(p, 'falloff');
		const bg = num(p, 'background');
		const cs = Array.from({ length: k }, () => ({
			x: lerp(0.1, 0.9, rng()) * w,
			y: lerp(0.1, 0.9, rng()) * h,
			s: spread * lerp(1, 0.2 + rng() * 1.6, variance),
			wt: 0.3 + rng()
		}));
		const total = cs.reduce((s, c) => s + c.wt, 0);
		const points: FieldPoint[] = [];
		let attempts = 0;
		while (points.length < count && attempts++ < count * 4) {
			if (rng() < bg) {
				points.push({ x: rng() * w, y: rng() * h, value: rng(), angle: rng() * TAU });
				continue;
			}
			let r = rng() * total;
			let ci = 0;
			for (; ci < k - 1; ci++) {
				r -= cs[ci].wt;
				if (r <= 0) break;
			}
			const c = cs[ci];
			let ox: number;
			let oy: number;
			if (falloff === 'gaussian') {
				ox = gaussian(rng) * c.s;
				oy = gaussian(rng) * c.s;
			} else {
				const t = rng() * TAU;
				const d =
					falloff === 'disc' ? Math.sqrt(rng()) * c.s * 2 : c.s * 2 * (1 + gaussian(rng) * 0.06);
				ox = Math.cos(t) * d;
				oy = Math.sin(t) * d;
			}
			const x = c.x + ox;
			const y = c.y + oy;
			if (!inside(x, y, w, h)) continue;
			points.push({ x, y, value: k > 1 ? ci / (k - 1) : 0.5, angle: Math.atan2(oy, ox) });
		}
		return { points };
	}
};

const sunflower: FieldDef = {
	id: 'sunflower',
	name: 'Sunflower',
	category: 'Geometric',
	description:
		'Fibonacci phyllotaxis. 137.5° (the golden angle) gives the classic seed head; nudge it for spirals and spokes.',
	params: [
		countParam(2500, [400, 8000], 30000, 'Seeds'),
		n('divergence', 'Divergence angle', 0, 360, 0.01, 137.51, { random: [134, 141], unit: '°' }),
		n('radius', 'Radius', 0.05, 3, 0.01, 0.9, { random: [0.5, 2] }),
		n('growth', 'Size by radius', -1, 1, 0.01, 0.5, {
			random: [-1, 1],
			hint: 'Positive = outer seeds bigger, negative = inner seeds bigger'
		}),
		n('jitter', 'Jitter', 0, 30, 0.1, 0, { random: [0, 4], unit: 'px' }),
		...centerParams()
	],
	generate({ width: w, height: h, rng, params: p }) {
		const count = Math.round(num(p, 'count'));
		const div = num(p, 'divergence') * DEG;
		const R = (num(p, 'radius') * Math.min(w, h)) / 2;
		const growth = num(p, 'growth');
		const jitter = num(p, 'jitter');
		const cx = num(p, 'centerX') * w;
		const cy = num(p, 'centerY') * h;
		const points: FieldPoint[] = [];
		for (let i = 0; i < count; i++) {
			const t = (i + 0.5) / count;
			const r = R * Math.sqrt(t);
			const th = i * div;
			const u = rng();
			const x = cx + Math.cos(th) * r + gaussian(rng) * jitter;
			const y = cy + Math.sin(th) * r + gaussian(rng) * jitter;
			if (!inside(x, y, w, h, 10)) continue;
			const weight = growth >= 0 ? lerp(u, t, growth) : lerp(u, 1 - t, -growth);
			points.push({ x, y, angle: th, value: t, weight });
		}
		return { points };
	}
};

const galaxy: FieldDef = {
	id: 'galaxy',
	name: 'Spiral Galaxy',
	category: 'Geometric',
	description: 'Logarithmic-ish spiral arms around a dense bulge, tilted in perspective.',
	params: [
		countParam(9000, [3000, 15000], 40000, 'Stars'),
		n('arms', 'Arms', 1, 8, 1, 3, { random: [2, 5] }),
		n('twist', 'Twist', 0, 3, 0.01, 1.1, { random: [0.4, 1.8], unit: 'turns' }),
		n('armSpread', 'Arm spread', 0, 1, 0.01, 0.35, { random: [0.12, 0.6] }),
		n('core', 'Core density', 0, 1, 0.01, 0.25, { random: [0.05, 0.45] }),
		n('radius', 'Radius', 0.1, 2.5, 0.01, 0.95, { random: [0.6, 1.4] }),
		n('tilt', 'Tilt', 0.1, 1, 0.01, 0.6, { random: [0.3, 1], hint: '1 = face-on' }),
		rotationParam(-20),
		...centerParams()
	],
	generate({ width: w, height: h, rng, params: p }) {
		const count = Math.round(num(p, 'count'));
		const arms = Math.max(1, Math.round(num(p, 'arms')));
		const twist = num(p, 'twist') * TAU;
		const spread = num(p, 'armSpread');
		const core = num(p, 'core');
		const R = (num(p, 'radius') * Math.min(w, h)) / 2;
		const tilt = num(p, 'tilt');
		const rot = num(p, 'rotation') * DEG;
		const cx = num(p, 'centerX') * w;
		const cy = num(p, 'centerY') * h;
		const cr = Math.cos(rot);
		const sr = Math.sin(rot);
		const points: FieldPoint[] = [];
		for (let i = 0; i < count; i++) {
			let lx: number;
			let ly: number;
			let a: number;
			let d: number;
			if (rng() < core) {
				const r = Math.abs(gaussian(rng)) * R * 0.13;
				const th = rng() * TAU;
				lx = Math.cos(th) * r;
				ly = Math.sin(th) * r;
				a = th + Math.PI / 2;
				d = r / R;
			} else {
				d = 0.04 + 0.96 * Math.pow(rng(), 0.85);
				const arm = Math.floor(rng() * arms);
				const th = (arm / arms) * TAU + twist * d;
				const s = spread * (0.12 + d * 0.55) * R * 0.45;
				lx = Math.cos(th) * d * R + gaussian(rng) * s;
				ly = Math.sin(th) * d * R + gaussian(rng) * s;
				a = th + Math.atan2(d * twist, 1);
			}
			ly *= tilt;
			const x = cx + lx * cr - ly * sr;
			const y = cy + lx * sr + ly * cr;
			if (!inside(x, y, w, h, 5)) continue;
			const dx = Math.cos(a);
			const dy = Math.sin(a) * tilt;
			points.push({
				x,
				y,
				value: clamp(d, 0, 1),
				angle: Math.atan2(dx * sr + dy * cr, dx * cr - dy * sr)
			});
		}
		return { points };
	}
};

const rings: FieldDef = {
	id: 'rings',
	name: 'Orbits & Rings',
	category: 'Geometric',
	description:
		'Concentric orbits like planetary rings or tree growth rings, wobbled and broken by noise.',
	supportsPaths: true,
	params: [
		n('rings', 'Rings', 1, 120, 1, 18, { random: [5, 45] }),
		n('inner', 'Inner radius', 0, 1.5, 0.01, 0.15, { random: [0, 0.5] }),
		n('outer', 'Outer radius', 0.05, 3, 0.01, 0.95, { random: [0.6, 1.8] }),
		n('density', 'Density', 0.5, 100, 0.5, 12, { random: [3, 30], unit: '/100px' }),
		n('wobble', 'Wobble', 0, 200, 1, 10, { random: [0, 60], unit: 'px' }),
		n('jitter', 'Scatter', 0, 40, 0.1, 2, { random: [0, 10], unit: 'px' }),
		n('gaps', 'Gaps', 0, 1, 0.01, 0, { random: [0, 0.6] }),
		n('tilt', 'Tilt', 0.05, 1, 0.01, 1, { random: [0.3, 1], hint: '1 = face-on' }),
		rotationParam(0),
		...centerParams()
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const k = Math.max(1, Math.round(num(p, 'rings')));
		const Rb = Math.min(w, h) / 2;
		const inner = num(p, 'inner') * Rb;
		const outer = num(p, 'outer') * Rb;
		const density = num(p, 'density');
		const wobble = num(p, 'wobble');
		const jitter = num(p, 'jitter');
		const gaps = num(p, 'gaps');
		const tilt = num(p, 'tilt');
		const rot = num(p, 'rotation') * DEG;
		const cx = num(p, 'centerX') * w;
		const cy = num(p, 'centerY') * h;
		const cr = Math.cos(rot);
		const sr = Math.sin(rot);
		const points: FieldPoint[] = [];
		const paths: FieldPath[] = [];
		const radiusAt = (r: number, th: number, j: number) =>
			r + wobble * noise(Math.cos(th) * 1.2 + j * 0.37, Math.sin(th) * 1.2 + j * 0.21);
		const isGap = (th: number, j: number) =>
			gaps > 0 && (noise(Math.cos(th) * 2 + j * 3.1, Math.sin(th) * 2 + j * 1.3) + 1) / 2 < gaps;
		const place = (th: number, rr: number): [number, number] => {
			const lx = Math.cos(th) * rr;
			const ly = Math.sin(th) * rr * tilt;
			return [cx + lx * cr - ly * sr, cy + lx * sr + ly * cr];
		};

		for (let j = 0; j < k && points.length < maxPoints; j++) {
			const r = k === 1 ? outer : lerp(inner, outer, j / (k - 1));
			const value = k === 1 ? 0.5 : j / (k - 1);
			const circ = TAU * Math.max(r, 1);
			const m = Math.max(3, Math.round((circ * density) / 100));
			for (let i = 0; i < m; i++) {
				const th = ((i + rng() * 0.5) / m) * TAU;
				if (isGap(th, j)) continue;
				const rr = radiusAt(r, th, j) + gaussian(rng) * jitter;
				const [x, y] = place(th, rr);
				if (!inside(x, y, w, h, 10)) continue;
				const dx = -Math.sin(th);
				const dy = Math.cos(th) * tilt;
				points.push({ x, y, value, angle: Math.atan2(dx * sr + dy * cr, dx * cr - dy * sr) });
			}
			// Continuous path, split at gaps.
			const segs = Math.max(24, Math.round(circ / 6));
			let line: number[] = [];
			for (let i = 0; i <= segs; i++) {
				const th = (i / segs) * TAU;
				if (isGap(th, j)) {
					if (line.length >= 4) paths.push({ points: line, value });
					line = [];
					continue;
				}
				line.push(...place(th, radiusAt(r, th, j)));
			}
			if (line.length >= 4) paths.push({ points: line, value, closed: gaps === 0 });
		}
		return { points, paths };
	}
};

const waves: FieldDef = {
	id: 'waves',
	name: 'Waves',
	category: 'Waves & Flow',
	description:
		'Rows of particles riding sine waves — phase-shifted, distorted by noise and scattered like spray.',
	supportsPaths: true,
	params: [
		n('rows', 'Rows', 1, 150, 1, 24, { random: [6, 60] }),
		n('points', 'Particles per row', 5, 1500, 5, 180, { random: [60, 400] }),
		n('amplitude', 'Amplitude', 0, 500, 1, 60, { random: [10, 180], unit: 'px' }),
		n('wavelength', 'Wavelength', 20, 4000, 10, 600, { random: [150, 1600], unit: 'px' }),
		n('phaseShift', 'Phase shift / row', 0, 1, 0.005, 0.04, { random: [0, 0.25], unit: 'cycles' }),
		n('ampMod', 'Amplitude drift', 0, 1, 0.01, 0.3, { random: [0, 0.9] }),
		n('distortion', 'Distortion', 0, 2, 0.01, 0.2, { random: [0, 0.9] }),
		n('scatter', 'Spray', 0, 120, 0.5, 4, { random: [0, 25], unit: 'px' }),
		n('coverage', 'Coverage', 0.1, 2, 0.01, 1.05, { random: [0.5, 1.3] }),
		n('direction', 'Direction', -90, 90, 1, 0, { random: [-35, 35], unit: '°' }),
		{ type: 'boolean', key: 'even', label: 'Even spacing', default: true, randomChance: 0.6 }
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const rows = Math.max(1, Math.round(num(p, 'rows')));
		const per = Math.round(num(p, 'points'));
		const amp = num(p, 'amplitude');
		const wl = num(p, 'wavelength');
		const phase = num(p, 'phaseShift') * TAU;
		const ampMod = num(p, 'ampMod');
		const distortion = num(p, 'distortion');
		const scatter = num(p, 'scatter');
		const coverage = num(p, 'coverage');
		const dir = num(p, 'direction') * DEG;
		const even = bool(p, 'even');
		const c = Math.cos(dir);
		const s = Math.sin(dir);
		// Canvas extent in the rotated wave frame.
		const W = w * Math.abs(c) + h * Math.abs(s);
		const H = w * Math.abs(s) + h * Math.abs(c);
		const k = TAU / wl;
		const span = H * coverage;

		const f = (u: number, r: number, v0: number) => {
			const mod = (noise(u / (wl * 2) + 50, r * 0.08 + 50) + 1) / 2;
			const a = amp * lerp(1, mod * 1.6, ampMod);
			return (
				v0 +
				a * Math.sin(k * u + phase * r) +
				distortion * amp * 1.2 * fbm(noise, u / (wl * 0.75), r * 0.15, 2)
			);
		};
		const toCanvas = (u: number, v: number): [number, number] => [
			w / 2 + u * c - v * s,
			h / 2 + u * s + v * c
		];

		const points: FieldPoint[] = [];
		const paths: FieldPath[] = [];
		for (let r = 0; r < rows && points.length < maxPoints; r++) {
			const v0 = -span / 2 + ((r + 0.5) / rows) * span;
			for (let i = 0; i < per; i++) {
				const u = even ? -W / 2 + ((i + 0.5) / per) * W : (rng() - 0.5) * W;
				const v = f(u, r, v0);
				const slope = (f(u + 1, r, v0) - f(u - 1, r, v0)) / 2;
				const [x, y] = toCanvas(u, v + gaussian(rng) * scatter);
				if (!inside(x, y, w, h, 4)) continue;
				points.push({
					x,
					y,
					angle: Math.atan2(slope, 1) + dir,
					value: (Math.sin(k * u + phase * r) + 1) / 2
				});
			}
			const line: number[] = [];
			const steps = Math.ceil(W / 8) + 4;
			for (let i = -2; i <= steps; i++) {
				const u = -W / 2 + (i / steps) * W;
				line.push(...toCanvas(u, f(u, r, v0)));
			}
			paths.push({ points: line, value: rows > 1 ? r / (rows - 1) : 0.5 });
		}
		return { points, paths };
	}
};

const ripples: FieldDef = {
	id: 'ripples',
	name: 'Ripples',
	category: 'Waves & Flow',
	description:
		'Interference of circular waves from point sources — raindrops on a pond, moiré patterns.',
	params: [
		n('sources', 'Sources', 1, 8, 1, 2, { random: [1, 5] }),
		countParam(9000, [4000, 12000], 40000),
		n('wavelength', 'Wavelength', 6, 500, 1, 60, { random: [25, 160], unit: 'px' }),
		n('sharpness', 'Sharpness', 0.5, 16, 0.1, 4, { random: [2, 7] }),
		n('decay', 'Fade with distance', 0, 1, 0.01, 0.3, { random: [0, 0.8] })
	],
	generate({ width: w, height: h, rng, params: p, maxPoints }) {
		const ns = Math.max(1, Math.round(num(p, 'sources')));
		const count = Math.min(num(p, 'count'), maxPoints);
		const wl = num(p, 'wavelength');
		const sharp = num(p, 'sharpness');
		const decay = num(p, 'decay');
		const k = TAU / wl;
		const D = Math.hypot(w, h);
		const src = Array.from({ length: ns }, () => ({
			x: lerp(-0.1, 1.1, rng()) * w,
			y: lerp(-0.1, 1.1, rng()) * h
		}));
		const points: FieldPoint[] = [];
		let attempts = 0;
		while (points.length < count && attempts++ < count * 30) {
			const x = rng() * w;
			const y = rng() * h;
			let sum = 0;
			let norm = 0;
			let gx = 0;
			let gy = 0;
			let fade = 0;
			for (const s of src) {
				const dx = x - s.x;
				const dy = y - s.y;
				const d = Math.hypot(dx, dy) + 1e-6;
				const a = Math.exp((-4 * d) / D);
				sum += a * Math.cos(k * d);
				norm += a;
				const g = (-a * k * Math.sin(k * d)) / d;
				gx += g * dx;
				gy += g * dy;
				if (a > fade) fade = a;
			}
			const v = (sum / norm + 1) / 2;
			if (rng() > Math.pow(v, sharp) * lerp(1, fade, decay)) continue;
			points.push({ x, y, value: v, angle: Math.atan2(gy, gx) + Math.PI / 2 });
		}
		return { points };
	}
};

const contours: FieldDef = {
	id: 'contours',
	name: 'Topography',
	category: 'Waves & Flow',
	description:
		'Particles gathered along the isolines of a noise terrain, like a contour map or sand dunes.',
	params: [
		countParam(14000, [6000, 22000], 50000),
		n('levels', 'Levels', 2, 60, 1, 12, { random: [5, 24] }),
		n('thickness', 'Line thickness', 0.01, 0.5, 0.005, 0.08, { random: [0.03, 0.18] }),
		noiseScaleParam(900, [400, 1600]),
		n('octaves', 'Detail', 1, 6, 1, 3, { random: [1, 4] })
	],
	generate({ width: w, height: h, rng, noise, params: p, maxPoints }) {
		const count = Math.min(num(p, 'count'), maxPoints);
		const levels = num(p, 'levels');
		const th = num(p, 'thickness');
		const fs = num(p, 'featureSize');
		const oct = Math.round(num(p, 'octaves'));
		const height = (x: number, y: number) =>
			clamp((fbm(noise, x / fs, y / fs, oct) + 0.75) / 1.5, 0, 1);
		const points: FieldPoint[] = [];
		const e = Math.max(1, fs * 0.01);
		let attempts = 0;
		while (points.length < count && attempts++ < count * 40) {
			const x = rng() * w;
			const y = rng() * h;
			const t = height(x, y);
			const fl = t * levels;
			const frac = fl - Math.floor(fl);
			const d = Math.min(frac, 1 - frac);
			if (rng() > Math.exp(-((d / th) ** 2))) continue;
			const gx = height(x + e, y) - height(x - e, y);
			const gy = height(x, y + e) - height(x, y - e);
			points.push({ x, y, value: t, angle: Math.atan2(gy, gx) + Math.PI / 2 });
		}
		return { points };
	}
};

const flow: FieldDef = {
	id: 'flow',
	name: 'Flow Field',
	category: 'Waves & Flow',
	description: 'Particles drifting along a Perlin-style noise field — wind, currents, hair, smoke.',
	supportsPaths: true,
	params: [
		...tracerParams({ count: 1200, steps: 60, stepLength: 4, spacing: 3 }),
		noiseScaleParam(500),
		n('turbulence', 'Turbulence', 0.1, 5, 0.01, 1, { random: [0.4, 2.5] }),
		n('octaves', 'Detail', 1, 5, 1, 2, { random: [1, 3] }),
		n('direction', 'Direction bias', -180, 180, 1, 0, { unit: '°' }),
		{
			type: 'boolean',
			key: 'curl',
			label: 'Curl noise (swirly)',
			default: false,
			randomChance: 0.35
		}
	],
	generate(ctx) {
		const { noise, params: p } = ctx;
		const fs = num(p, 'featureSize');
		const turb = num(p, 'turbulence');
		const oct = Math.round(num(p, 'octaves'));
		const dir = num(p, 'direction') * DEG;
		const curl = bool(p, 'curl');
		const field = (x: number, y: number) => fbm(noise, x / fs, y / fs, oct);
		const angleAt = curl
			? (x: number, y: number) => {
					const e = 1;
					const dx = field(x + e, y) - field(x - e, y);
					const dy = field(x, y + e) - field(x, y - e);
					return Math.atan2(-dx, dy) + dir;
				}
			: (x: number, y: number) => field(x, y) * Math.PI * turb + dir;
		return traceVectorField(ctx, angleAt, (x, y) => noiseValue(noise, x, y, fs * 1.5));
	}
};

const vortex: FieldDef = {
	id: 'vortex',
	name: 'Vortex',
	category: 'Waves & Flow',
	description: 'Whirlpools and cyclones — particles swirling around (and into) rotating centres.',
	supportsPaths: true,
	params: [
		...tracerParams({
			count: 700,
			steps: 120,
			stepLength: 4,
			spacing: 3,
			randomCount: [200, 1500],
			randomSteps: [40, 250]
		}),
		n('vortices', 'Vortices', 1, 10, 1, 3, { random: [1, 5] }),
		n('pull', 'Inward pull', -1, 1, 0.01, 0.25, { random: [-0.5, 0.6] }),
		{ type: 'boolean', key: 'mixed', label: 'Mixed spin', default: true, randomChance: 0.6 },
		n('noise', 'Noise', 0, 1, 0.01, 0.1, { random: [0, 0.4] }),
		noiseScaleParam(500)
	],
	generate(ctx) {
		const { width: w, height: h, rng, noise, params: p } = ctx;
		const nv = Math.max(1, Math.round(num(p, 'vortices')));
		const pull = num(p, 'pull');
		const mixed = bool(p, 'mixed');
		const nz = num(p, 'noise');
		const fs = num(p, 'featureSize');
		const vs = Array.from({ length: nv }, (_, i) => ({
			x: lerp(0.15, 0.85, rng()) * w,
			y: lerp(0.15, 0.85, rng()) * h,
			s: (mixed && i % 2 ? -1 : 1) * (0.5 + rng())
		}));
		const scale = Math.min(w, h) / 2;
		const angleAt = (x: number, y: number) => {
			let vx = 0;
			let vy = 0;
			for (const v of vs) {
				const dx = x - v.x;
				const dy = y - v.y;
				const f = (v.s * scale) / (dx * dx + dy * dy + 400);
				const af = Math.abs(f);
				vx += -dy * f - dx * af * pull;
				vy += dx * f - dy * af * pull;
			}
			return Math.atan2(vy, vx) + noise(x / fs, y / fs) * nz * Math.PI;
		};
		const valueAt = (x: number, y: number) => {
			let m = Infinity;
			for (const v of vs) m = Math.min(m, Math.hypot(x - v.x, y - v.y));
			return clamp(m / scale, 0, 1);
		};
		return traceVectorField(ctx, angleAt, valueAt);
	}
};

const magnetic: FieldDef = {
	id: 'magnetic',
	name: 'Magnetic Field',
	category: 'Waves & Flow',
	description:
		'Field lines between positive and negative poles. Try Scatter + Line shape for iron filings.',
	supportsPaths: true,
	params: [
		...tracerParams({
			count: 160,
			steps: 400,
			stepLength: 3,
			spacing: 4,
			randomCount: [60, 400],
			randomSteps: [300, 800]
		}),
		n('charges', 'Poles', 2, 12, 1, 4, { random: [2, 7] }),
		{
			type: 'select',
			key: 'seeding',
			label: 'Line seeding',
			options: [
				{ value: 'poles', label: 'From poles' },
				{ value: 'random', label: 'Random' }
			],
			default: 'poles',
			when: isStreamlines
		}
	],
	generate(ctx) {
		const { width: w, height: h, rng, params: p } = ctx;
		const nc = Math.max(2, Math.round(num(p, 'charges')));
		const step = num(p, 'stepLength');
		const cs = Array.from({ length: nc }, (_, i) => ({
			x: lerp(0.15, 0.85, rng()) * w,
			y: lerp(0.15, 0.85, rng()) * h,
			q: (i % 2 ? -1 : 1) * (0.6 + rng() * 0.8)
		}));
		const stop = Math.max(4, step * 1.5);
		const angleAt = (x: number, y: number) => {
			let ex = 0;
			let ey = 0;
			for (const c of cs) {
				const dx = x - c.x;
				const dy = y - c.y;
				const d2 = dx * dx + dy * dy;
				if (c.q < 0 && d2 < stop * stop) return null;
				const d3 = Math.pow(d2 + 1, 1.5);
				ex += (c.q * dx) / d3;
				ey += (c.q * dy) / d3;
			}
			return Math.atan2(ey, ex);
		};
		const scale = Math.min(w, h) / 4;
		const valueAt = (x: number, y: number) => {
			let v = 0;
			for (const c of cs) v += c.q / (Math.hypot(x - c.x, y - c.y) / scale + 0.05);
			return (Math.tanh(v * 0.5) + 1) / 2;
		};
		let seeds: Seed[] | undefined;
		if (str(p, 'seeding') === 'poles') {
			const pos = cs.filter((c) => c.q > 0);
			const per = Math.max(1, Math.round(num(p, 'count') / pos.length));
			seeds = [];
			for (const c of pos) {
				const off = rng() * TAU;
				for (let i = 0; i < per; i++) {
					const a = off + (i / per) * TAU;
					seeds.push({ x: c.x + Math.cos(a) * 6, y: c.y + Math.sin(a) * 6, value: i / per });
				}
			}
		}
		return traceVectorField(ctx, angleAt, valueAt, seeds);
	}
};

export const FIELDS: FieldDef[] = [
	random,
	poisson,
	grid,
	starfield,
	clusters,
	sunflower,
	galaxy,
	rings,
	waves,
	ripples,
	contours,
	flow,
	vortex,
	magnetic
];

export const FIELD_MAP: Record<string, FieldDef> = Object.fromEntries(FIELDS.map((f) => [f.id, f]));

export function defaultParams(field: FieldDef): ParamValues {
	return Object.fromEntries(field.params.map((d) => [d.key, d.default]));
}
