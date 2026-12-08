<script lang="ts">
	import { Slider } from '#lib/components/ui/slider/index.js';

	let {
		label,
		value = $bindable(),
		min,
		max,
		step = 0.01,
		unit = '',
		hint
	}: {
		label: string;
		value: [number, number];
		min: number;
		max: number;
		step?: number;
		unit?: string;
		hint?: string;
	} = $props();

	const decimals = $derived((String(step).split('.')[1] ?? '').length);
</script>

<div class="grid gap-2">
	<div class="flex items-center justify-between gap-2">
		<span class="truncate text-xs text-muted-foreground" title={hint}>{label}</span>
		<span class="font-mono text-xs tabular-nums">
			{value[0].toFixed(decimals)} – {value[1].toFixed(decimals)}
			{#if unit}<span class="text-[10px] text-muted-foreground">{unit}</span>{/if}
		</span>
	</div>
	<Slider
		type="multiple"
		bind:value={() => value, (v: number[]) => (value = [v[0], v[1]])}
		{min}
		{max}
		{step}
		aria-label={label}
	/>
</div>
