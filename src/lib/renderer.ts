import type { Config } from './engine/config';
import { renderToCanvas, renderToPngBlob, renderToSvg } from './engine/render';
import { buildScene } from './engine/scene';
import type { RenderStats, WorkerRequest, WorkerResponse } from './engine/worker';

type Pending = { resolve: (v: never) => void; reject: (e: Error) => void };
type IdRequest = Exclude<WorkerRequest, { type: 'init' | 'render' }>;
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

/**
 * Drives the preview canvas. Rendering happens in a Web Worker on an OffscreenCanvas when
 * available (keeps sliders buttery), with a main-thread fallback. Requests are coalesced:
 * while a frame is rendering, only the most recent config is queued.
 */
export class PreviewRenderer {
	private worker: Worker | null = null;
	private busy = false;
	private queued: { config: Config; scale: number } | null = null;
	private nextId = 1;
	private requests = new Map<number, Pending>();

	constructor(
		private canvas: HTMLCanvasElement,
		private onStats: (s: RenderStats) => void
	) {
		if ('transferControlToOffscreen' in canvas && typeof Worker !== 'undefined') {
			try {
				this.worker = new Worker(new URL('./engine/worker.ts', import.meta.url), {
					type: 'module'
				});
				const off = canvas.transferControlToOffscreen();
				this.post({ type: 'init', canvas: off }, [off]);
				this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.onMessage(e.data);
			} catch (err) {
				console.warn('Falling back to main-thread rendering', err);
				this.worker = null;
			}
		}
	}

	private post(msg: WorkerRequest, transfer: Transferable[] = []) {
		this.worker!.postMessage(msg, transfer);
	}

	private onMessage(msg: WorkerResponse) {
		if (msg.type === 'rendered') {
			this.onStats(msg.stats);
			this.busy = false;
			this.pump();
			return;
		}
		const req = this.requests.get(msg.id);
		if (!req) {
			// Errors from preview renders have no pending request.
			if (msg.type === 'error') {
				console.error(msg.message);
				this.busy = false;
				this.pump();
			}
			return;
		}
		this.requests.delete(msg.id);
		if (msg.type === 'error') req.reject(new Error(msg.message));
		else if (msg.type === 'png') req.resolve(msg.blob as never);
		else if (msg.type === 'svg') req.resolve(msg.svg as never);
	}

	render(config: Config, scale: number) {
		this.queued = { config, scale };
		this.pump();
	}

	private pump() {
		if (this.busy || !this.queued) return;
		const job = this.queued;
		this.queued = null;
		this.busy = true;
		if (this.worker) {
			this.post({ type: 'render', id: 0, config: job.config, scale: job.scale });
			return;
		}
		requestAnimationFrame(() => {
			try {
				const scene = buildScene(job.config);
				const t = performance.now();
				renderToCanvas(this.canvas, scene, job.scale);
				this.onStats({
					particles: scene.particles.length,
					paths: scene.paths.length,
					buildMs: scene.buildMs,
					renderMs: performance.now() - t
				});
			} finally {
				this.busy = false;
				this.pump();
			}
		});
	}

	private request<T>(msg: WithoutId<IdRequest>): Promise<T> {
		const id = this.nextId++;
		return new Promise<T>((resolve, reject) => {
			this.requests.set(id, { resolve: resolve as (v: never) => void, reject });
			this.post({ ...msg, id } as WorkerRequest);
		});
	}

	async exportPng(config: Config, scale: number): Promise<Blob> {
		if (this.worker) return this.request<Blob>({ type: 'png', config, scale });
		return renderToPngBlob(buildScene(config), scale);
	}

	async exportSvg(config: Config): Promise<string> {
		if (this.worker) return this.request<string>({ type: 'svg', config });
		return renderToSvg(
			buildScene(config),
			`particlefield · field=${config.field} · seed=${config.seed}`
		);
	}

	destroy() {
		this.worker?.terminate();
		this.worker = null;
		for (const r of this.requests.values()) r.reject(new Error('Renderer destroyed'));
		this.requests.clear();
	}
}
