<script lang="ts">
	import { STROKE_SHAPES, SvgPathSink, traceShape, type ShapeId } from '#lib/engine/shapes.js';

	let { shape, class: className = 'size-4' }: { shape: ShapeId; class?: string } = $props();

	const d = $derived.by(() => {
		const sink = new SvgPathSink(2);
		const size = shape === 'sparkle' ? 5 : shape === 'star' ? 6.2 : 6.5;
		const angle = shape === 'line' ? -Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : 0;
		traceShape(sink, shape, 12, shape === 'star' ? 12.8 : 12, size, angle, 18);
		return sink.d;
	});
	const stroke = $derived(STROKE_SHAPES.has(shape));
</script>

<svg viewBox="0 0 24 24" class={className} aria-hidden="true">
	<path
		{d}
		fill={stroke ? 'none' : 'currentColor'}
		stroke={stroke ? 'currentColor' : 'none'}
		stroke-width="2"
		stroke-linecap="round"
	/>
</svg>
