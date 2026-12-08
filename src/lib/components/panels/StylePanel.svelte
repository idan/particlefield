<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import { BLEND_MODES, LINE_MODES, ROTATION_MODES, type LineMode } from '#lib/engine/config.js';
	import { SHAPES, STROKE_SHAPES, type ShapeId } from '#lib/engine/shapes.js';
	import { app } from '#lib/state.svelte.js';
	import DiceFive from 'phosphor-svelte/lib/DiceFive';
	import RangeRow from '../controls/RangeRow.svelte';
	import Section from '../controls/Section.svelte';
	import SelectRow from '../controls/SelectRow.svelte';
	import ShapeIcon from '../controls/ShapeIcon.svelte';
	import SliderRow from '../controls/SliderRow.svelte';
	import SwitchRow from '../controls/SwitchRow.svelte';

	const s = $derived(app.config.style);
	const accentOptions = [
		{ value: 'none', label: 'None' },
		...SHAPES.map((x) => ({ value: x.id, label: x.label }))
	];
	const usesStroke = $derived(
		!s.filled ||
			STROKE_SHAPES.has(s.shape) ||
			(s.accentShape !== 'none' && STROKE_SHAPES.has(s.accentShape))
	);
	const accentPct = {
		get value() {
			return Math.round(app.config.style.accentAmount * 1000) / 10;
		},
		set value(v: number) {
			app.config.style.accentAmount = v / 100;
		}
	};
</script>

<Section title="Shape">
	{#snippet actions()}
		<Button
			variant="ghost"
			size="icon-xs"
			title="Randomize style"
			onclick={() => app.randomize('style')}
		>
			<DiceFive />
		</Button>
	{/snippet}
	<ToggleGroup.Root
		type="single"
		variant="outline"
		spacing={1}
		class="grid w-full grid-cols-5"
		value={s.shape}
		onValueChange={(v: string) => v && (app.config.style.shape = v as ShapeId)}
	>
		{#each SHAPES as shape (shape.id)}
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<ToggleGroup.Item
							{...props}
							value={shape.id}
							aria-label={shape.label}
							class="h-9 w-full"
						>
							<ShapeIcon shape={shape.id} class="size-4.5" />
						</ToggleGroup.Item>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>{shape.label}</Tooltip.Content>
			</Tooltip.Root>
		{/each}
	</ToggleGroup.Root>
	<SwitchRow label="Filled" bind:checked={app.config.style.filled} hint="Off = outlines only" />
	{#if usesStroke}
		<SliderRow
			label="Stroke width"
			bind:value={app.config.style.strokeWidth}
			min={0.1}
			max={10}
			step={0.1}
			unit="px"
		/>
	{/if}
	{#if s.shape === 'line'}
		<SliderRow
			label="Line length"
			bind:value={app.config.style.lineLength}
			min={0.5}
			max={30}
			step={0.1}
			unit="×"
			hint="Line length as a multiple of particle size"
		/>
	{/if}
</Section>

<Section title="Size & opacity">
	<RangeRow
		label="Size"
		bind:value={app.config.style.size}
		min={0.1}
		max={40}
		step={0.1}
		unit="px"
	/>
	<SliderRow
		label="Small-particle bias"
		bind:value={app.config.style.sizeSkew}
		min={0.1}
		max={6}
		step={0.05}
		hint="Higher = most particles stay small, a few get big"
	/>
	<RangeRow label="Opacity" bind:value={app.config.style.opacity} min={0} max={1} step={0.01} />
	<SwitchRow
		label="Opacity follows size"
		bind:checked={app.config.style.opacityBySize}
		hint="Bigger particles are more opaque"
	/>
</Section>

<Section title="Rotation">
	<SelectRow label="Mode" bind:value={app.config.style.rotationMode} options={ROTATION_MODES} />
	<SliderRow
		label="Offset"
		bind:value={app.config.style.rotation}
		min={-180}
		max={180}
		step={1}
		unit="°"
	/>
	<SliderRow
		label="Jitter"
		bind:value={app.config.style.rotationJitter}
		min={0}
		max={360}
		step={1}
		unit="°"
	/>
</Section>

{#if app.field.supportsPaths}
	<Section title="Lines">
		<ToggleGroup.Root
			type="single"
			variant="outline"
			size="sm"
			class="w-full"
			value={s.lineMode}
			onValueChange={(v: string) => v && (app.config.style.lineMode = v as LineMode)}
		>
			{#each LINE_MODES as m (m.value)}
				<ToggleGroup.Item value={m.value} class="flex-1 text-xs">{m.label}</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		{#if s.lineMode !== 'particles'}
			<SliderRow
				label="Line width"
				bind:value={app.config.style.lineWidth}
				min={0.1}
				max={12}
				step={0.1}
				unit="px"
			/>
			<SliderRow
				label="Line opacity"
				bind:value={app.config.style.lineOpacity}
				min={0}
				max={1}
				step={0.01}
			/>
		{/if}
	</Section>
{/if}

<Section title="Accents">
	<SelectRow
		label="Accent shape"
		bind:value={app.config.style.accentShape}
		options={accentOptions}
		hint="The biggest particles are drawn as this shape — great for bright stars"
	/>
	{#if s.accentShape !== 'none'}
		<SliderRow label="Amount" bind:value={accentPct.value} min={0} max={20} step={0.1} unit="%" />
		<SliderRow
			label="Scale"
			bind:value={app.config.style.accentScale}
			min={0.5}
			max={8}
			step={0.05}
			unit="×"
		/>
	{/if}
</Section>

<Section title="Effects">
	<SliderRow
		label="Glow radius"
		bind:value={app.config.style.glow}
		min={0}
		max={60}
		step={0.5}
		unit="px"
	/>
	{#if s.glow > 0}
		<SliderRow
			label="Glow strength"
			bind:value={app.config.style.glowStrength}
			min={0}
			max={3}
			step={0.05}
		/>
	{/if}
	<SelectRow label="Blend" bind:value={app.config.style.blend} options={BLEND_MODES} />
	<SliderRow
		label="Edge fade"
		bind:value={app.config.style.edgeFade}
		min={0}
		max={1}
		step={0.01}
		hint="Fade particles out towards the canvas edges"
	/>
</Section>
