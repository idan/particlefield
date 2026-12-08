<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { onMount } from 'svelte';
	import { ModeWatcher, setMode } from 'mode-watcher';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Default to dark until the user picks a theme (mode-watcher can't do this without SSR).
	onMount(() => {
		if (!localStorage.getItem('particlefield:theme-chosen')) setMode('dark');
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Particle Field</title>
</svelte:head>

<ModeWatcher defaultMode="dark" />
<Toaster position="bottom-right" />
<Tooltip.Provider delayDuration={300}>
	{@render children()}
</Tooltip.Provider>
