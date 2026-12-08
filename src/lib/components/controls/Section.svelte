<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, actions, children }: { title?: string; actions?: Snippet; children: Snippet } =
		$props();
</script>

<section class="grid gap-3.5">
	{#if title || actions}
		<div class="flex h-6 items-center justify-between">
			{#if title}
				<h3 class="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
					{title}
				</h3>
			{/if}
			{@render actions?.()}
		</div>
	{/if}
	{@render children()}
</section>
