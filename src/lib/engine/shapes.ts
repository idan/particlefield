/**
 * Shape geometry shared by the canvas renderer, the SVG exporter and the UI icons.
 * Shapes are traced into an abstract PathSink so all outputs stay pixel-consistent.
 */

export interface PathSink {
	moveTo(x: number, y: number): void;
	lineTo(x: number, y: number): void;
	quadTo(cx: number, cy: number, x: number, y: number): void;
	circle(cx: number, cy: number, r: number): void;
	close(): void;
}

export const SHAPES = [
	{ id: 'circle', label: 'Dot' },
	{ id: 'ring', label: 'Ring' },
	{ id: 'square', label: 'Square' },
	{ id: 'diamond', label: 'Diamond' },
	{ id: 'triangle', label: 'Triangle' },
	{ id: 'hexagon', label: 'Hexagon' },
	{ id: 'star', label: 'Star' },
	{ id: 'sparkle', label: 'Sparkle' },
	{ id: 'cross', label: 'Cross' },
	{ id: 'line', label: 'Line' }
] as const;

export type ShapeId = (typeof SHAPES)[number]['id'];

/** Shapes that are always drawn as strokes, regardless of the fill setting. */
export const STROKE_SHAPES: ReadonlySet<ShapeId> = new Set(['ring', 'line']);

function polygon(sink: PathSink, pts: number[], x: number, y: number, angle: number) {
	const c = Math.cos(angle);
	const s = Math.sin(angle);
	for (let i = 0; i < pts.length; i += 2) {
		const px = x + pts[i] * c - pts[i + 1] * s;
		const py = y + pts[i] * s + pts[i + 1] * c;
		if (i === 0) sink.moveTo(px, py);
		else sink.lineTo(px, py);
	}
	sink.close();
}

function regular(n: number, r: number, offset = 0): number[] {
	const pts: number[] = [];
	for (let i = 0; i < n; i++) {
		const a = offset + (i / n) * Math.PI * 2;
		pts.push(Math.cos(a) * r, Math.sin(a) * r);
	}
	return pts;
}

function starPts(points: number, outer: number, inner: number): number[] {
	const pts: number[] = [];
	for (let i = 0; i < points * 2; i++) {
		const a = -Math.PI / 2 + (i / (points * 2)) * Math.PI * 2;
		const r = i % 2 === 0 ? outer : inner;
		pts.push(Math.cos(a) * r, Math.sin(a) * r);
	}
	return pts;
}

/**
 * Trace a shape centred at (x, y). `size` is a radius-like measure so different shapes
 * read with similar visual weight. `length` is used by the line shape only.
 */
export function traceShape(
	sink: PathSink,
	shape: ShapeId,
	x: number,
	y: number,
	size: number,
	angle: number,
	length: number
) {
	const r = size;
	switch (shape) {
		case 'circle':
		case 'ring':
			sink.circle(x, y, r);
			return;
		case 'square':
			polygon(sink, regular(4, r * 1.25, Math.PI / 4), x, y, angle);
			return;
		case 'diamond':
			polygon(sink, [r * 1.45, 0, 0, r * 0.85, -r * 1.45, 0, 0, -r * 0.85], x, y, angle);
			return;
		case 'triangle':
			polygon(sink, regular(3, r * 1.4, 0), x, y, angle);
			return;
		case 'hexagon':
			polygon(sink, regular(6, r * 1.1, 0), x, y, angle);
			return;
		case 'star':
			polygon(sink, starPts(5, r * 1.5, r * 0.6), x, y, angle + Math.PI / 2);
			return;
		case 'cross': {
			const a = r * 1.4;
			const t = r * 0.32;
			polygon(
				sink,
				[-t, -a, t, -a, t, -t, a, -t, a, t, t, t, t, a, -t, a, -t, t, -a, t, -a, -t, -t, -t],
				x,
				y,
				angle
			);
			return;
		}
		case 'sparkle': {
			// Four-point star with concave edges ✦
			const R = r * 2;
			const k = R * 0.12;
			const c = Math.cos(angle);
			const s = Math.sin(angle);
			const tx = (px: number, py: number) => x + px * c - py * s;
			const ty = (px: number, py: number) => y + px * s + py * c;
			sink.moveTo(tx(0, -R), ty(0, -R));
			sink.quadTo(tx(k, -k), ty(k, -k), tx(R, 0), ty(R, 0));
			sink.quadTo(tx(k, k), ty(k, k), tx(0, R), ty(0, R));
			sink.quadTo(tx(-k, k), ty(-k, k), tx(-R, 0), ty(-R, 0));
			sink.quadTo(tx(-k, -k), ty(-k, -k), tx(0, -R), ty(0, -R));
			sink.close();
			return;
		}
		case 'line': {
			const h = length / 2;
			const dx = Math.cos(angle) * h;
			const dy = Math.sin(angle) * h;
			sink.moveTo(x - dx, y - dy);
			sink.lineTo(x + dx, y + dy);
			return;
		}
	}
}

/** Trace a smoothed polyline (quadratic midpoint smoothing) from flat [x0, y0, x1, y1, …]. */
export function tracePolyline(sink: PathSink, pts: ArrayLike<number>, closed = false) {
	const n = pts.length / 2;
	if (n < 2) return;
	sink.moveTo(pts[0], pts[1]);
	if (n === 2) {
		sink.lineTo(pts[2], pts[3]);
		return;
	}
	for (let i = 1; i < n - 1; i++) {
		const x = pts[i * 2];
		const y = pts[i * 2 + 1];
		const mx = (x + pts[i * 2 + 2]) / 2;
		const my = (y + pts[i * 2 + 3]) / 2;
		sink.quadTo(x, y, mx, my);
	}
	sink.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
	if (closed) sink.close();
}

/** PathSink that writes compact SVG path data. */
export class SvgPathSink implements PathSink {
	d = '';
	constructor(private precision = 2) {}
	private f(v: number) {
		const m = 10 ** this.precision;
		return String(Math.round(v * m) / m);
	}
	moveTo(x: number, y: number) {
		this.d += `M${this.f(x)} ${this.f(y)}`;
	}
	lineTo(x: number, y: number) {
		this.d += `L${this.f(x)} ${this.f(y)}`;
	}
	quadTo(cx: number, cy: number, x: number, y: number) {
		this.d += `Q${this.f(cx)} ${this.f(cy)} ${this.f(x)} ${this.f(y)}`;
	}
	circle(cx: number, cy: number, r: number) {
		const rr = this.f(r);
		this.d += `M${this.f(cx - r)} ${this.f(cy)}a${rr} ${rr} 0 1 0 ${this.f(2 * r)} 0a${rr} ${rr} 0 1 0 ${this.f(-2 * r)} 0Z`;
	}
	close() {
		this.d += 'Z';
	}
}

/** PathSink that forwards to a 2D canvas context (the caller handles beginPath/fill/stroke). */
export function canvasSink(
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
): PathSink {
	return {
		moveTo: (x, y) => ctx.moveTo(x, y),
		lineTo: (x, y) => ctx.lineTo(x, y),
		quadTo: (cx, cy, x, y) => ctx.quadraticCurveTo(cx, cy, x, y),
		circle: (cx, cy, r) => {
			ctx.moveTo(cx + r, cy);
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
		},
		close: () => ctx.closePath()
	};
}
