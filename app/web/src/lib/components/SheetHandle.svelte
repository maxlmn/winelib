<script lang="ts">
	import { page } from '$app/state';
	import { sheet } from '#lib/sheet.svelte.ts';

	/** The handle of a phone's page over its map (app.css: html.map-full, html.sheet-down): dragged, the page follows
	 * the finger, down to the whole map or up over it; tapped, it goes to the map, or back. It stays under the bar
	 * while the page scrolls, so the map is a tap away from anywhere in a long list. */
	const PEEK = 84; // what shows of the page when it's down (app.css: --sheet-peek)

	let el = $state<HTMLButtonElement>();
	let dragging = $state(false);
	let start = { y: 0, at: 0, drop: 0 };
	let moved = false;
	let lifted = -Infinity;
	let back = 0; // where the page was scrolled to when a tap set it aside: another tap goes back there

	const root = () => document.documentElement;
	const main = () => el?.closest('main') ?? null;
	const cssPx = (name: string) => parseFloat(getComputedStyle(root()).getPropertyValue(name)) || 0;

	/** how far the page slides from the map's half to its top just showing */
	function dropOf() {
		const m = main();
		if (!m) return 0;
		const top = parseFloat(getComputedStyle(m).paddingTop) + cssPx('--nav-h');
		const bar = document.querySelector<HTMLElement>('.tabbar')?.offsetHeight ?? 0;
		return Math.max(0, root().clientHeight - bar - PEEK - top);
	}

	function measure() {
		root().style.setProperty('--sheet-drop', `${dropOf()}px`);
	}

	$effect(() => {
		void page.url.pathname;
		back = 0;
		sheet.down = false;
	});
	$effect(() => {
		const down = sheet.down;
		if (down) {
			measure();
			back = window.scrollY;
			window.scrollTo(0, 0);
		}
		root().classList.toggle('sheet-down', down);
		if (!down && back) {
			window.scrollTo(0, back);
			back = 0;
		}
		return () => root().classList.remove('sheet-down');
	});

	function ondown(e: PointerEvent) {
		if (e.button) return;
		el!.setPointerCapture(e.pointerId);
		const drop = dropOf();
		start = { y: e.clientY, at: sheet.down ? drop : -window.scrollY, drop };
		dragging = true;
		moved = false;
	}
	// one position for both: above 0 the page slid down that much, under 0 scrolled up that much
	const at = (e: PointerEvent) => Math.min(start.drop, start.at + e.clientY - start.y);
	function onmove(e: PointerEvent) {
		if (!dragging) return;
		if (Math.abs(e.clientY - start.y) > 6) moved = true;
		if (!moved) return;
		const p = at(e);
		main()?.style.setProperty('transition', 'none');
		main()?.style.setProperty('transform', p > 0 ? `translateY(${p}px)` : 'none');
		window.scrollTo(0, Math.max(0, -p));
	}
	function release(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		lifted = e.timeStamp;
		if (!moved) {
			if (e.type === 'pointerup') sheet.down = !sheet.down;
			return;
		}
		const p = at(e);
		const was = start.at === start.drop;
		main()?.style.removeProperty('transition');
		main()?.style.removeProperty('transform');
		if (e.type === 'pointercancel') return;
		back = 0;
		// past a third of the way, it goes the rest
		sheet.down = p > 0 && (was ? p > start.drop * 0.67 : p > start.drop * 0.33);
	}
	// A tap is taken as the finger lifts (a browser may send no click for the one after a drag); a click with no
	// finger or mouse just before it is a keyboard's or a screen reader's
	// (and touchend is kept from clicking whatever the page has moved under the finger)
	function onclick(e: MouseEvent) {
		if (e.timeStamp - lifted > 600) sheet.down = !sheet.down;
	}
</script>

<svelte:window onresize={() => sheet.down && measure()} />

<button
	bind:this={el}
	class="sheet-handle"
	class:dragging
	aria-label={sheet.down ? 'Show the page' : 'Show the whole map'}
	aria-expanded={!sheet.down}
	onpointerdown={ondown}
	onpointermove={onmove}
	onpointerup={release}
	onpointercancel={release}
	{onclick}
	ontouchend={(e) => e.cancelable && e.preventDefault()}><span></span></button
>

<style>
	.sheet-handle {
		display: none;
	}
	@media (max-width: 760px) {
		:global(html.map-full) .sheet-handle {
			display: grid;
			place-items: center;
			position: sticky;
			top: var(--nav-h, 52px);
			z-index: 12;
			width: 96px;
			height: 32px;
			margin: -32px auto 0;
			padding: 0;
			border: 0;
			background: none;
			cursor: grab;
			touch-action: none;
			pointer-events: auto;
		}
		.sheet-handle span {
			width: 52px;
			height: 16px;
			border: 1px solid var(--border);
			border-radius: 10px;
			background: linear-gradient(var(--muted), var(--muted)) center / 28px 3px no-repeat, var(--surface);
			box-shadow: var(--shadow);
		}
		/* down: the whole of what shows is the handle */
		:global(html.map-full.sheet-down) .sheet-handle {
			position: relative; /* the page clips then: sticky would count from its padding */
			top: auto;
			width: 100%;
			height: 116px;
			margin-bottom: -84px;
			place-items: start center;
			padding-top: 8px;
		}
	}
</style>
