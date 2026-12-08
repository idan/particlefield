<script lang="ts">
	import { Slider } from '#lib/components/ui/slider/index.js';

	let {
		label,
		value = $bindable(),
		min,
		max,
		step = 1,
		unit = '',
		hint
	}: {
		label: string;
		value: number;
		min: number;
		max: number;
		step?: number;
		unit?: string;
		hint?: string;
	} = $props();

	const id = $props.id();
	const decimals = $derived((String(step).split('.')[1] ?? '').length);

	function commit(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const v = parseFloat(input.value);
		if (Number.isFinite(v)) value = Math.min(max, Math.max(min, v));
		input.value = value.toFixed(decimals);
	}
</script>

<div class="grid gap-2">
	<div class="flex items-center justify-between gap-2">
		<label for={id} class="truncate text-xs text-muted-foreground" title={hint}>{label}</label>
		<div class="flex items-baseline gap-1">
			<input
				{id}
				inputmode="decimal"
				class="w-16 rounded px-1 text-right font-mono text-xs tabular-nums outline-none hover:bg-muted focus:bg-muted"
				value={Number(value).toFixed(decimals)}
				onchange={commit}
				onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
			/>
			{#if unit}<span class="w-6 text-[10px] text-muted-foreground">{unit}</span>{/if}
		</div>
	</div>
	<Slider type="single" bind:value {min} {max} {step} aria-label={label} />
</div>
