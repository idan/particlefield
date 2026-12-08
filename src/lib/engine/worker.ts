/// <reference lib="webworker" />
import type { Config } from './config';
import { renderToCanvas, renderToPngBlob, renderToSvg } from './render';
import { buildScene } from './scene';

export type WorkerRequest =
	| { type: 'init'; canvas: OffscreenCanvas }
	| { type: 'render'; id: number; config: Config; scale: number }
	| { type: 'png'; id: number; config: Config; scale: number }
	| { type: 'svg'; id: number; config: Config };

export type WorkerResponse =
	| { type: 'rendered'; id: number; stats: RenderStats }
	| { type: 'png'; id: number; blob: Blob }
	| { type: 'svg'; id: number; svg: string }
	| { type: 'error'; id: number; message: string };

export interface RenderStats {
	particles: number;
	paths: number;
	buildMs: number;
	renderMs: number;
}

let canvas: OffscreenCanvas | null = null;

export function svgComment(config: Config) {
	return `particlefield · field=${config.field} · seed=${config.seed}`;
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
	const msg = e.data;
	const post = (r: WorkerResponse) => (self as unknown as Worker).postMessage(r);
	if (msg.type === 'init') {
		canvas = msg.canvas;
		return;
	}
	try {
		if (msg.type === 'render') {
			if (!canvas) throw new Error('Canvas not initialised');
			const scene = buildScene(msg.config);
			const t = performance.now();
			renderToCanvas(canvas, scene, msg.scale);
			post({
				type: 'rendered',
				id: msg.id,
				stats: {
					particles: scene.particles.length,
					paths: scene.paths.length,
					buildMs: scene.buildMs,
					renderMs: performance.now() - t
				}
			});
		} else if (msg.type === 'png') {
			const blob = await renderToPngBlob(buildScene(msg.config), msg.scale);
			post({ type: 'png', id: msg.id, blob });
		} else if (msg.type === 'svg') {
			post({
				type: 'svg',
				id: msg.id,
				svg: renderToSvg(buildScene(msg.config), svgComment(msg.config))
			});
		}
	} catch (err) {
		post({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
	}
};
