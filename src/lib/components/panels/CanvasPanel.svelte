<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { CANVAS_PRESETS } from '#lib/engine/config.js';
	import { app } from '#lib/state.svelte.js';
	import Swap from 'phosphor-svelte/lib/Swap';
	import Section from '../controls/Section.svelte';

	const cv = $derived(app.config.canvas);
	const MAX = 8192;

	function setDim(key: 'width' | 'height', e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const v = Math.round(Number(input.value));
		if (Number.isFinite(v) && v >= 16) app.config.canvas[key] = Math.min(MAX, v);
		input.value = String(app.config.canvas[key]);
	}

	function swap() {
		const { width, height } = app.config.canvas;
		app.config.canvas.width = height;
		app.config.canvas.height = width;
	}

	function gcd(a: number, b: number): number {
		return b ? gcd(b, a % b) : a;
	}
	const ratio = $derived.by(() => {
		const g = gcd(cv.width, cv.height);
		const a = cv.width / g;
		const b = cv.height / g;
		return a <= 64 && b <= 64 ? `${a}:${b}` : (cv.width / cv.height).toFixed(3);
	});
	const exportW = $derived(Math.round(cv.width * cv.exportScale));
	const exportH = $derived(Math.round(cv.height * cv.exportScale));
</script>

<Section title="Canvas size">
	<div class="flex items-end gap-2">
		<label class="grid flex-1 gap-1.5">
			<span class="text-xs text-muted-foreground">Width</span>
			<Input
				type="number"
				min={16}
				max={MAX}
				value={cv.width}
				onchange={(e) => setDim('width', e)}
				class="h-8 font-mono"
			/>
		</label>
		<Button
			variant="ghost"
			size="icon"
			onclick={swap}
			title="Swap width and height"
			aria-label="Swap dimensions"
		>
			<Swap />
		</Button>
		<label class="grid flex-1 gap-1.5">
			<span class="text-xs text-muted-foreground">Height</span>
			<Input
				type="number"
				min={16}
				max={MAX}
				value={cv.height}
				onchange={(e) => setDim('height', e)}
				class="h-8 font-mono"
			/>
		</label>
	</div>
	<p class="text-xs text-muted-foreground">Aspect ratio {ratio}</p>
</Section>

<Section title="Presets">
	<div class="grid grid-cols-2 gap-1.5">
		{#each CANVAS_PRESETS as p (p.label)}
			{@const active = cv.width === p.width && cv.height === p.height}
			<button
				type="button"
				class={[
					'flex items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors hover:bg-muted',
					active && 'border-ring bg-muted'
				]}
				onclick={() => {
					app.config.canvas.width = p.width;
					app.config.canvas.height = p.height;
				}}
			>
				<span class="flex size-6 shrink-0 items-center justify-center">
					<span
						class="rounded-[2px] border border-foreground/60"
						style:width="{(p.width / Math.max(p.width, p.height)) * 20}px"
						style:height="{(p.height / Math.max(p.width, p.height)) * 20}px"
					></span>
				</span>
				<span class="grid min-w-0">
					<span class="truncate text-xs font-medium">{p.label}</span>
					<span class="font-mono text-[10px] text-muted-foreground">{p.width}×{p.height}</span>
				</span>
			</button>
		{/each}
	</div>
</Section>

<Section title="PNG export scale">
	<ToggleGroup.Root
		type="single"
		variant="outline"
		size="sm"
		class="w-full"
		value={String(cv.exportScale)}
		onValueChange={(v: string) => v && (app.config.canvas.exportScale = Number(v))}
	>
		{#each [0.5, 1, 2, 3, 4] as s (s)}
			<ToggleGroup.Item value={String(s)} class="flex-1 font-mono text-xs">{s}×</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	<p class="text-xs text-muted-foreground">
		PNG exports at <span class="font-mono text-foreground">{exportW}×{exportH}</span>. SVG is
		resolution-independent.
		{#if exportW * exportH > 120_000_000}
			<span class="text-destructive">This is very large and may fail in some browsers.</span>
		{/if}
	</p>
</Section>
