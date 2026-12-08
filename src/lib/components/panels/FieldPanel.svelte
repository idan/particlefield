<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { FIELDS } from '#lib/engine/fields.js';
	import type { FieldCategory } from '#lib/engine/types.js';
	import { app } from '#lib/state.svelte.js';
	import ArrowCounterClockwise from 'phosphor-svelte/lib/ArrowCounterClockwise';
	import DiceFive from 'phosphor-svelte/lib/DiceFive';
	import CaretLeft from 'phosphor-svelte/lib/CaretLeft';
	import CaretRight from 'phosphor-svelte/lib/CaretRight';
	import ParamControl from '../controls/ParamControl.svelte';
	import Section from '../controls/Section.svelte';

	const categories: FieldCategory[] = ['Scatter', 'Geometric', 'Waves & Flow'];

	function cycle(dir: number) {
		const i = FIELDS.findIndex((f) => f.id === app.config.field);
		app.config.field = FIELDS[(i + dir + FIELDS.length) % FIELDS.length].id;
	}
</script>

<Section title="Field type">
	<div class="flex gap-1">
		<Button variant="outline" size="icon" onclick={() => cycle(-1)} aria-label="Previous field">
			<CaretLeft />
		</Button>
		<Select.Root type="single" bind:value={app.config.field}>
			<Select.Trigger class="min-w-0 flex-1 justify-between">
				<span class="truncate">{app.field.name}</span>
			</Select.Trigger>
			<Select.Content class="max-h-96">
				{#each categories as cat (cat)}
					<Select.Group>
						<Select.GroupHeading>{cat}</Select.GroupHeading>
						{#each FIELDS.filter((f) => f.category === cat) as f (f.id)}
							<Select.Item value={f.id} label={f.name} />
						{/each}
					</Select.Group>
				{/each}
			</Select.Content>
		</Select.Root>
		<Button variant="outline" size="icon" onclick={() => cycle(1)} aria-label="Next field">
			<CaretRight />
		</Button>
	</div>
	<p class="text-xs leading-relaxed text-muted-foreground">{app.field.description}</p>
</Section>

<Section title="Parameters">
	{#snippet actions()}
		<div class="flex gap-0.5">
			<Button
				variant="ghost"
				size="icon-xs"
				title="Reset to defaults"
				onclick={() => app.resetFieldParams()}
			>
				<ArrowCounterClockwise />
			</Button>
			<Button
				variant="ghost"
				size="icon-xs"
				title="Randomize these parameters"
				onclick={() => app.randomize('field')}
			>
				<DiceFive />
			</Button>
		</div>
	{/snippet}
	{#key app.config.field}
		{#each app.field.params as def (def.key)}
			{#if !def.when || def.when(app.params)}
				<ParamControl {def} bind:value={app.config.fieldParams[app.config.field][def.key]} />
			{/if}
		{/each}
	{/key}
</Section>
