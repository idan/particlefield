<script lang="ts">
	import { Switch } from '#lib/components/ui/switch/index.js';

	let {
		label,
		checked = $bindable(),
		hint
	}: { label: string; checked: boolean; hint?: string } = $props();
	const id = $props.id();
</script>

<div class="flex items-center justify-between gap-2">
	<label for={id} class="text-xs text-muted-foreground" title={hint}>{label}</label>
	<Switch {id} bind:checked size="sm" />
</div>
