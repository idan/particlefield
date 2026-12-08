<script lang="ts">
	import { onMount } from 'svelte';
	import { mode, toggleMode } from 'mode-watcher';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { ScrollArea } from '#lib/components/ui/scroll-area/index.js';
	import { Toggle } from '#lib/components/ui/toggle/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import FieldPanel from '#lib/components/panels/FieldPanel.svelte';
	import StylePanel from '#lib/components/panels/StylePanel.svelte';
	import ColorPanel from '#lib/components/panels/ColorPanel.svelte';
	import CanvasPanel from '#lib/components/panels/CanvasPanel.svelte';
	import { app } from '#lib/state.svelte.js';
	import { PreviewRenderer } from '#lib/renderer.js';
	import type { RenderStats } from '#lib/engine/worker.js';
	import Shuffle from 'phosphor-svelte/lib/Shuffle';
	import ArrowUUpLeft from 'phosphor-svelte/lib/ArrowUUpLeft';
	import ArrowUUpRight from 'phosphor-svelte/lib/ArrowUUpRight';
	import DiceFive from 'phosphor-svelte/lib/DiceFive';
	import LockSimple from 'phosphor-svelte/lib/LockSimple';
	import LockSimpleOpen from 'phosphor-svelte/lib/LockSimpleOpen';
	import DownloadSimple from 'phosphor-svelte/lib/DownloadSimple';
	import Copy from 'phosphor-svelte/lib/Copy';
	import Sun from 'phosphor-svelte/lib/Sun';
	import Moon from 'phosphor-svelte/lib/Moon';
	import Sparkle from 'phosphor-svelte/lib/Sparkle';

	app.init();
	if (import.meta.env.DEV) (window as unknown as { pf: typeof app }).pf = app;

	let canvas: HTMLCanvasElement;
	let renderer = $state<PreviewRenderer | null>(null);
	let stats = $state<RenderStats | null>(null);
	let areaW = $state(0);
	let areaH = $state(0);
	let exporting = $state<null | 'png' | 'svg' | 'copy'>(null);
	let tab = $state('field');

	const PAD = 28;
	const display = $derived.by(() => {
		const { width, height } = app.config.canvas;
		const aw = Math.max(40, areaW - PAD * 2);
		const ah = Math.max(40, areaH - PAD * 2);
		const s = Math.min(aw / width, ah / height);
		return { w: Math.floor(width * s), h: Math.floor(height * s), s };
	});
	const dpr = window.devicePixelRatio || 1;
	// Render the preview at display resolution (capped) — exports always use full resolution.
	const previewScale = $derived(
		Math.round(Math.min(2, Math.max(0.05, display.s * dpr)) * 100) / 100
	);

	onMount(() => {
		renderer = new PreviewRenderer(canvas, (s) => (stats = s));
		return () => renderer?.destroy();
	});

	$effect(() => {
		const cfg = app.snapshot();
		if (!renderer || areaW === 0) return;
		renderer.render(cfg, previewScale);
	});

	$effect(() => {
		app.snapshot();
		$state.snapshot(app.locks);
		const t = setTimeout(() => app.persist(), 400);
		return () => clearTimeout(t);
	});

	const fileBase = () => `particlefield-${app.config.field}-${app.config.seed}`;

	function download(blob: Blob, name: string) {
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
	}

	async function exportPng() {
		if (!renderer || exporting) return;
		exporting = 'png';
		const { width, height, exportScale } = app.config.canvas;
		try {
			const blob = await renderer.exportPng(app.snapshot(), exportScale);
			const name = `${fileBase()}.png`;
			download(blob, name);
			toast.success(`Saved ${name}`, {
				description: `${Math.round(width * exportScale)}×${Math.round(height * exportScale)} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`
			});
		} catch (e) {
			toast.error('PNG export failed', { description: e instanceof Error ? e.message : String(e) });
		} finally {
			exporting = null;
		}
	}

	async function exportSvg() {
		if (!renderer || exporting) return;
		exporting = 'svg';
		try {
			const svg = await renderer.exportSvg(app.snapshot());
			const blob = new Blob([svg], { type: 'image/svg+xml' });
			const name = `${fileBase()}.svg`;
			download(blob, name);
			toast.success(`Saved ${name}`, {
				description: `${((stats?.particles ?? 0) + (stats?.paths ?? 0)).toLocaleString()} elements · ${(blob.size / 1024 / 1024).toFixed(1)} MB`
			});
		} catch (e) {
			toast.error('SVG export failed', { description: e instanceof Error ? e.message : String(e) });
		} finally {
			exporting = null;
		}
	}

	async function copyPng() {
		if (!renderer || exporting) return;
		exporting = 'copy';
		try {
			// Pass the promise straight to ClipboardItem so Safari keeps the user-gesture context.
			const blob = renderer.exportPng(app.snapshot(), app.config.canvas.exportScale);
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
			toast.success('PNG copied to clipboard');
		} catch (e) {
			toast.error('Copy failed', { description: e instanceof Error ? e.message : String(e) });
		} finally {
			exporting = null;
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [contenteditable="true"], [role="listbox"]')) return;
		const arrowsFree = !t.closest(
			'[role="slider"], [role="tablist"], [role="radiogroup"], [role="group"], [data-slot="toggle-group"]'
		);
		switch (e.key) {
			case 'r':
			case 'R':
				app.randomize();
				break;
			case 's':
			case 'S':
				app.reseed();
				break;
			case 'ArrowLeft':
				if (!arrowsFree) return;
				app.back();
				break;
			case 'ArrowRight':
				if (!arrowsFree) return;
				app.forward();
				break;
			default:
				return;
		}
		e.preventDefault();
	}

	const locks = [
		{ key: 'field', label: 'Field' },
		{ key: 'style', label: 'Style' },
		{ key: 'color', label: 'Colors' }
	] as const;
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground md:flex-row">
	<!-- Sidebar ------------------------------------------------------------------------------- -->
	<aside
		class="flex max-h-[55dvh] w-full shrink-0 flex-col border-b bg-card md:max-h-none md:w-[340px] md:border-r md:border-b-0"
	>
		<header class="flex items-center gap-2.5 px-4 pt-4 pb-3">
			<div
				class="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"
			>
				<Sparkle weight="fill" class="size-4" />
			</div>
			<div class="grid leading-tight">
				<h1 class="text-sm font-semibold">Particle Field</h1>
				<p class="text-[11px] text-muted-foreground">Procedural particle generator</p>
			</div>
			<Button
				variant="ghost"
				size="icon-sm"
				class="ml-auto"
				onclick={() => {
					toggleMode();
					localStorage.setItem('particlefield:theme-chosen', '1');
				}}
				aria-label="Toggle theme"
			>
				{#if mode.current === 'dark'}<Sun />{:else}<Moon />{/if}
			</Button>
		</header>

		<div class="grid gap-2.5 border-b px-4 pb-4">
			<div class="flex gap-1.5">
				<Button size="lg" class="flex-1" onclick={() => app.randomize()}>
					<Shuffle weight="bold" />
					Randomize
					<kbd class="ml-1 rounded bg-primary-foreground/15 px-1.5 font-mono text-[10px]">R</kbd>
				</Button>
				<Tooltip.Root>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="outline"
								size="icon-lg"
								disabled={!app.canBack}
								onclick={() => app.back()}
								aria-label="Previous"
							>
								<ArrowUUpLeft />
							</Button>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content>Previous result (←)</Tooltip.Content>
				</Tooltip.Root>
				<Tooltip.Root>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="outline"
								size="icon-lg"
								disabled={!app.canForward}
								onclick={() => app.forward()}
								aria-label="Next"
							>
								<ArrowUUpRight />
							</Button>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content>Next result (→)</Tooltip.Content>
				</Tooltip.Root>
			</div>

			<div class="flex items-center gap-1">
				<span class="mr-1 text-xs text-muted-foreground">Keep</span>
				{#each locks as l (l.key)}
					<Toggle
						size="sm"
						variant="outline"
						class="flex-1 gap-1 text-xs data-[state=on]:border-ring"
						bind:pressed={app.locks[l.key]}
						title={`Keep ${l.label.toLowerCase()} when randomizing`}
					>
						{#if app.locks[l.key]}<LockSimple weight="fill" />{:else}<LockSimpleOpen />{/if}
						{l.label}
					</Toggle>
				{/each}
			</div>

			<div class="flex items-center gap-2">
				<label for="seed" class="text-xs text-muted-foreground">Seed</label>
				<input
					id="seed"
					class="h-7 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:bg-input/30"
					inputmode="numeric"
					value={app.config.seed}
					onchange={(e) => {
						const v = parseInt((e.currentTarget as HTMLInputElement).value, 10);
						if (Number.isFinite(v)) app.config.seed = Math.abs(v);
					}}
				/>
				<Button
					variant="outline"
					size="icon-sm"
					onclick={() => app.reseed()}
					title="New seed (S)"
					aria-label="New seed"
				>
					<DiceFive />
				</Button>
				<span class="w-12 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
					{app.historyIndex + 1}/{app.history.length}
				</span>
			</div>
		</div>

		<Tabs.Root bind:value={tab} class="flex min-h-0 flex-1 flex-col gap-0">
			<div class="px-4 pt-3 pb-1">
				<Tabs.List class="w-full">
					<Tabs.Trigger value="field">Field</Tabs.Trigger>
					<Tabs.Trigger value="style">Style</Tabs.Trigger>
					<Tabs.Trigger value="color">Color</Tabs.Trigger>
					<Tabs.Trigger value="canvas">Canvas</Tabs.Trigger>
				</Tabs.List>
			</div>
			<ScrollArea class="min-h-0 flex-1">
				<div class="px-4 pt-2 pb-6">
					<Tabs.Content value="field" class="grid gap-6"><FieldPanel /></Tabs.Content>
					<Tabs.Content value="style" class="grid gap-6"><StylePanel /></Tabs.Content>
					<Tabs.Content value="color" class="grid gap-6"><ColorPanel /></Tabs.Content>
					<Tabs.Content value="canvas" class="grid gap-6"><CanvasPanel /></Tabs.Content>
				</div>
			</ScrollArea>
		</Tabs.Root>

		<div class="grid grid-cols-[1fr_1fr_auto] gap-1.5 border-t p-3">
			<Button onclick={exportPng} disabled={!!exporting}>
				<DownloadSimple />
				{exporting === 'png' ? 'Rendering…' : 'PNG'}
			</Button>
			<Button variant="secondary" onclick={exportSvg} disabled={!!exporting}>
				<DownloadSimple />
				{exporting === 'svg' ? 'Building…' : 'SVG'}
			</Button>
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="outline"
							size="icon"
							onclick={copyPng}
							disabled={!!exporting}
							aria-label="Copy PNG to clipboard"
						>
							<Copy />
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>Copy PNG to clipboard</Tooltip.Content>
			</Tooltip.Root>
		</div>
	</aside>

	<!-- Preview ------------------------------------------------------------------------------- -->
	<main class="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/40">
		<div class="relative min-h-0 flex-1" bind:clientWidth={areaW} bind:clientHeight={areaH}>
			<div class="absolute inset-0 flex items-center justify-center">
				<div
					class={[
						'relative shadow-2xl ring-1 ring-foreground/10',
						app.config.color.transparent && 'checkerboard'
					]}
					style:width="{display.w}px"
					style:height="{display.h}px"
				>
					<canvas bind:this={canvas} class="block size-full"></canvas>
				</div>
			</div>
		</div>
		<footer
			class="flex h-9 shrink-0 items-center gap-3 border-t px-4 text-xs text-muted-foreground"
		>
			<span class="font-mono text-foreground">
				{app.config.canvas.width}×{app.config.canvas.height}
			</span>
			{#if stats}
				<span>{stats.particles.toLocaleString()} particles</span>
				{#if stats.paths}<span>{stats.paths.toLocaleString()} lines</span>{/if}
				<span class="font-mono tabular-nums">{Math.round(stats.buildMs + stats.renderMs)} ms</span>
			{/if}
			<span class="ml-auto hidden gap-3 lg:flex">
				<span><kbd class="kbd">R</kbd> randomize</span>
				<span><kbd class="kbd">S</kbd> new seed</span>
				<span><kbd class="kbd">←</kbd><kbd class="kbd">→</kbd> history</span>
			</span>
		</footer>
	</main>
</div>

<style>
	.checkerboard {
		background: repeating-conic-gradient(#8882 0% 25%, transparent 0% 50%) 0 0 / 16px 16px;
	}
	.kbd {
		display: inline-block;
		min-width: 1.25rem;
		margin-right: 0.15rem;
		padding: 0 0.3rem;
		border: 1px solid var(--border);
		border-radius: 0.25rem;
		font-family: ui-monospace, monospace;
		font-size: 10px;
		text-align: center;
	}
</style>
