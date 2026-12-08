<script lang="ts" generics="T extends string">
	import * as Select from '#lib/components/ui/select/index.js';

	let {
		label,
		value = $bindable(),
		options,
		hint
	}: {
		label: string;
		value: T;
		options: readonly { value: T; label: string }[];
		hint?: string;
	} = $props();

	const selected = $derived(options.find((o) => o.value === value)?.label ?? value);
</script>

<div class="flex items-center justify-between gap-3">
	<span class="shrink-0 text-xs text-muted-foreground" title={hint}>{label}</span>
	<Select.Root type="single" bind:value>
		<Select.Trigger size="sm" class="min-w-0 flex-1 justify-between text-xs" aria-label={label}>
			<span class="truncate">{selected}</span>
		</Select.Trigger>
		<Select.Content>
			{#each options as o (o.value)}
				<Select.Item value={o.value} label={o.label} class="text-xs" />
			{/each}
		</Select.Content>
	</Select.Root>
</div>
