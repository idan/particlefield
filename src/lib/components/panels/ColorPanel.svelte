<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { PALETTES, luminance, randomPalette, type Palette } from '#lib/engine/color.js';
	import { COLOR_MODES } from '#lib/engine/config.js';
	import { mulberry32, randomSeed } from '#lib/engine/rng.js';
	import { app } from '#lib/state.svelte.js';
	import DiceFive from 'phosphor-svelte/lib/DiceFive';
	import Plus from 'phosphor-svelte/lib/Plus';
	import X from 'phosphor-svelte/lib/X';
	import Section from '../controls/Section.svelte';
	import SelectRow from '../controls/SelectRow.svelte';
	import SwitchRow from '../controls/SwitchRow.svelte';

	const c = $derived(app.config.color);

	/** Most legible palette colour against the palette background. */
	function labelColor(p: Palette) {
		const bg = luminance(p.background);
		return p.colors.reduce((best, col) =>
			Math.abs(luminance(col) - bg) > Math.abs(luminance(best) - bg) ? col : best
		);
	}

	function apply(p: Palette) {
		app.config.color.palette = p.name;
		app.config.color.background = p.background;
		app.config.color.colors = [...p.colors];
	}

	function generate() {
		apply(randomPalette(mulberry32(randomSeed())));
	}

	function setColor(i: number, v: string) {
		app.config.color.colors[i] = v;
		app.config.color.palette = 'Custom';
	}

	function addColor() {
		const last = c.colors[c.colors.length - 1] ?? '#ffffff';
		app.config.color.colors.push(last);
		app.config.color.palette = 'Custom';
	}

	function removeColor(i: number) {
		if (c.colors.length <= 1) return;
		app.config.color.colors.splice(i, 1);
		app.config.color.palette = 'Custom';
	}
</script>

<Section title="Palettes">
	{#snippet actions()}
		<div class="flex gap-0.5">
			<Button
				variant="ghost"
				size="xs"
				title="Generate a random harmonious palette"
				onclick={generate}
			>
				<DiceFive /> Generate
			</Button>
		</div>
	{/snippet}
	<div class="grid grid-cols-2 gap-1.5">
		{#each PALETTES as p (p.name)}
			<button
				type="button"
				onclick={() => apply(p)}
				class={[
					'group flex h-10 items-center gap-2 overflow-hidden rounded-md border px-2 text-left ring-offset-background transition-all hover:ring-2 hover:ring-ring/40',
					c.palette === p.name && 'ring-2 ring-ring'
				]}
				style:background={p.background}
				title={p.name}
			>
				<span class="flex -space-x-1">
					{#each p.colors.slice(0, 5) as col, i (i)}
						<span class="size-3 rounded-full ring-1 ring-black/20" style:background={col}></span>
					{/each}
				</span>
				<span class="truncate text-[10px] font-medium" style:color={labelColor(p)}>{p.name}</span>
			</button>
		{/each}
	</div>
</Section>

<Section title="Colors">
	<div class="flex flex-wrap gap-1.5">
		{#each c.colors as col, i (i)}
			<div class="group relative">
				<label
					class="block size-8 cursor-pointer rounded-md border shadow-xs"
					style:background={col}
					title={col}
				>
					<input
						type="color"
						class="sr-only"
						value={col}
						oninput={(e) => setColor(i, (e.currentTarget as HTMLInputElement).value)}
					/>
				</label>
				{#if c.colors.length > 1}
					<button
						type="button"
						class="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border bg-background text-foreground group-hover:flex"
						onclick={() => removeColor(i)}
						aria-label="Remove color"
					>
						<X class="size-2.5" />
					</button>
				{/if}
			</div>
		{/each}
		{#if c.colors.length < 12}
			<button
				type="button"
				class="flex size-8 items-center justify-center rounded-md border border-dashed text-muted-foreground hover:bg-muted hover:text-foreground"
				onclick={addColor}
				aria-label="Add color"
			>
				<Plus class="size-4" />
			</button>
		{/if}
	</div>
	<SelectRow label="Color mapping" bind:value={app.config.color.mode} options={COLOR_MODES} />
</Section>

<Section title="Background">
	<div class="flex items-center justify-between gap-2">
		<span class="text-xs text-muted-foreground">Background</span>
		<label
			class={[
				'flex h-7 cursor-pointer items-center gap-2 rounded-md border px-2',
				c.transparent && 'opacity-40'
			]}
		>
			<span class="size-4 rounded-sm border" style:background={c.background}></span>
			<span class="font-mono text-xs uppercase">{c.background}</span>
			<input
				type="color"
				class="sr-only"
				value={c.background}
				oninput={(e) => {
					app.config.color.background = (e.currentTarget as HTMLInputElement).value;
					app.config.color.palette = 'Custom';
				}}
			/>
		</label>
	</div>
	<SwitchRow
		label="Transparent background"
		bind:checked={app.config.color.transparent}
		hint="Export PNG/SVG without a background fill"
	/>
</Section>
