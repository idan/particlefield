import type { BlendMode } from './config';
import type { Scene } from './scene';
import { STROKE_SHAPES, SvgPathSink, canvasSink, tracePolyline, traceShape } from './shapes';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

const CANVAS_BLEND: Record<BlendMode, GlobalCompositeOperation> = {
	normal: 'source-over',
	additive: 'lighter',
	screen: 'screen',
	multiply: 'multiply'
};

const CSS_BLEND: Record<BlendMode, string> = {
	normal: 'normal',
	additive: 'plus-lighter',
	screen: 'screen',
	multiply: 'multiply'
};

/** Effective line length for the `line` shape. */
const lineLen = (scene: Scene, size: number) => size * 2 * scene.lineLength;

function drawContent(ctx: Ctx2D, scene: Scene) {
	const sink = canvasSink(ctx);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';

	if (scene.paths.length) {
		ctx.lineWidth = scene.lineWidth;
		for (const p of scene.paths) {
			ctx.globalAlpha = p.alpha;
			ctx.strokeStyle = p.color;
			ctx.beginPath();
			tracePolyline(sink, p.points, p.closed);
			ctx.stroke();
		}
	}

	ctx.lineWidth = scene.strokeWidth;
	for (const p of scene.particles) {
		ctx.globalAlpha = p.alpha;
		const stroke = !scene.filled || STROKE_SHAPES.has(p.shape);
		ctx.beginPath();
		traceShape(sink, p.shape, p.x, p.y, p.size, p.angle, lineLen(scene, p.size));
		if (stroke) {
			ctx.strokeStyle = p.color;
			ctx.stroke();
		} else {
			ctx.fillStyle = p.color;
			ctx.fill();
		}
	}
	ctx.globalAlpha = 1;
}

function makeCanvas(w: number, h: number): AnyCanvas {
	if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
}

/** Renders a scene to a canvas at the given pixel scale (canvas is resized). */
export function renderToCanvas(canvas: AnyCanvas, scene: Scene, scale = 1) {
	const W = Math.max(1, Math.round(scene.width * scale));
	const H = Math.max(1, Math.round(scene.height * scale));
	if (canvas.width !== W) canvas.width = W;
	if (canvas.height !== H) canvas.height = H;
	const ctx = canvas.getContext('2d') as Ctx2D | null;
	if (!ctx) throw new Error('2D canvas not supported');

	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.globalCompositeOperation = 'source-over';
	ctx.globalAlpha = 1;
	ctx.filter = 'none';
	ctx.clearRect(0, 0, W, H);
	if (scene.background) {
		ctx.fillStyle = scene.background;
		ctx.fillRect(0, 0, W, H);
	}
	const op = CANVAS_BLEND[scene.blend];

	if (scene.glow <= 0) {
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		ctx.globalCompositeOperation = op;
		drawContent(ctx, scene);
		ctx.globalCompositeOperation = 'source-over';
		return;
	}

	// Glow: draw particles on a separate layer, then composite a blurred copy underneath.
	const layer = makeCanvas(W, H);
	const lctx = layer.getContext('2d') as Ctx2D;
	lctx.setTransform(scale, 0, 0, scale, 0, 0);
	lctx.globalCompositeOperation = op;
	drawContent(lctx, scene);

	ctx.globalCompositeOperation = op;
	ctx.filter = `blur(${scene.glow * scale}px)`;
	let strength = scene.glowStrength;
	while (strength > 0) {
		ctx.globalAlpha = Math.min(1, strength);
		ctx.drawImage(layer, 0, 0);
		strength -= 1;
	}
	ctx.filter = 'none';
	ctx.globalAlpha = 1;
	ctx.drawImage(layer, 0, 0);
	ctx.globalCompositeOperation = 'source-over';
}

export async function renderToPngBlob(scene: Scene, scale = 1): Promise<Blob> {
	const canvas = makeCanvas(Math.round(scene.width * scale), Math.round(scene.height * scale));
	renderToCanvas(canvas, scene, scale);
	if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas)
		return canvas.convertToBlob({ type: 'image/png' });
	const el = canvas as HTMLCanvasElement;
	return new Promise((resolve, reject) =>
		el.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png')
	);
}

/* ------------------------------------------------------------------------------------------ */
/* SVG                                                                                         */
/* ------------------------------------------------------------------------------------------ */

const r2 = (v: number) => Math.round(v * 100) / 100;
const op = (a: number) => (a >= 0.999 ? '' : ` opacity="${r2(a)}"`);

export function renderToSvg(scene: Scene, comment?: string): string {
	const { width: w, height: h } = scene;
	const out: string[] = [];
	out.push(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
	);
	if (comment) out.push(`<!-- ${comment.replace(/--/g, '—')} -->`);

	const blend = scene.blend !== 'normal';
	if (scene.glow > 0 || blend) {
		out.push('<defs>');
		if (blend) out.push(`<style>.pf,.pf>g>*{mix-blend-mode:${CSS_BLEND[scene.blend]}}</style>`);
		if (scene.glow > 0) {
			out.push(
				`<filter id="pf-glow" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">` +
					`<feGaussianBlur in="SourceGraphic" stdDeviation="${r2(scene.glow)}" result="blur"/>` +
					`<feComponentTransfer in="blur" result="glow"><feFuncA type="linear" slope="${r2(scene.glowStrength)}"/></feComponentTransfer>` +
					`<feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
			);
		}
		out.push('</defs>');
	}
	if (scene.background) out.push(`<rect width="${w}" height="${h}" fill="${scene.background}"/>`);

	out.push(`<g class="pf"${scene.glow > 0 ? ' filter="url(#pf-glow)"' : ''}>`);

	if (scene.paths.length) {
		out.push(
			`<g fill="none" stroke-width="${r2(scene.lineWidth)}" stroke-linecap="round" stroke-linejoin="round">`
		);
		for (const p of scene.paths) {
			const sink = new SvgPathSink(1);
			tracePolyline(sink, p.points, p.closed);
			out.push(`<path d="${sink.d}" stroke="${p.color}"${op(p.alpha)}/>`);
		}
		out.push('</g>');
	}

	out.push(
		`<g stroke-width="${r2(scene.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
	);
	for (const p of scene.particles) {
		const stroke = !scene.filled || STROKE_SHAPES.has(p.shape);
		const paint = stroke ? `fill="none" stroke="${p.color}"` : `fill="${p.color}"`;
		if (p.shape === 'circle' || p.shape === 'ring') {
			out.push(
				`<circle cx="${r2(p.x)}" cy="${r2(p.y)}" r="${r2(p.size)}" ${paint}${op(p.alpha)}/>`
			);
			continue;
		}
		const sink = new SvgPathSink(2);
		traceShape(sink, p.shape, p.x, p.y, p.size, p.angle, lineLen(scene, p.size));
		out.push(`<path d="${sink.d}" ${paint}${op(p.alpha)}/>`);
	}
	out.push('</g></g></svg>');
	return out.join('\n');
}
