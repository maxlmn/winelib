<script lang="ts">
	/** WineLib's mark, the "poured pin": a map pin half filled with wine, the same in every palette. Its light colours
	 * on a light theme, its dark ones on a dark theme; the gap at the wine's surface is the ground. The same drawing
	 * as the favicon and the icons (scripts/brand.mjs draws those, with these paths and colours). */
	let { size = 22 }: { size?: number } = $props();
</script>

<svg class="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<path class="top" d="M13.01 24.4A19 19 0 0 1 50.99 24.4Z" />
	<path class="wine" d="M13.03 26H50.97A19 19 0 0 1 47.95 35.32L32 60 16.05 35.32A19 19 0 0 1 13.03 26Z" />
</svg>

<style>
	.logo {
		flex: none;
		display: block;
		--logo-top: #f4d3da;
		--logo-wine: #7b1e3a;
	}
	:global(:root[data-theme='dark']) .logo {
		--logo-top: #f2c6cf;
		--logo-wine: #c23b63;
	}
	.top {
		fill: var(--logo-top);
	}
	.wine {
		fill: var(--logo-wine);
	}
</style>
