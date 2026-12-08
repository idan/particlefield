<script lang="ts">
	import type { ParamDef, ParamValue } from '#lib/engine/types.js';
	import SelectRow from './SelectRow.svelte';
	import SliderRow from './SliderRow.svelte';
	import SwitchRow from './SwitchRow.svelte';

	let { def, value = $bindable() }: { def: ParamDef; value: ParamValue } = $props();
</script>

{#if def.type === 'number'}
	<SliderRow
		label={def.label}
		bind:value={value as number}
		min={def.min}
		max={def.max}
		step={def.step}
		unit={def.unit}
		hint={def.hint}
	/>
{:else if def.type === 'boolean'}
	<SwitchRow label={def.label} bind:checked={value as boolean} hint={def.hint} />
{:else}
	<SelectRow label={def.label} bind:value={value as string} options={def.options} hint={def.hint} />
{/if}
