<script lang="ts">
	/** A small badge for a cru: gold "GC" for a grand cru, silver "1er" for a premier cru; `partial`: only outlined (a
	 * lieu-dit only partly in it) */
	let { cru, partial = false, big = false }: { cru: number | null | undefined; partial?: boolean; big?: boolean } = $props();
</script>

{#if cru === 1 || cru === 2}
	<span class="pin" class:gc={cru === 2} class:partial class:big title="{partial ? 'Partly ' : ''}{cru === 2 ? 'Grand Cru' : 'Premier Cru'}"
		>{cru === 2 ? 'GC' : '1er'}</span
	>
{/if}

<style>
	.pin {
		display: inline-block;
		margin-left: 5px;
		padding: 0 4px;
		border-radius: 4px;
		font-size: 9.5px;
		font-weight: 700;
		line-height: 14px;
		letter-spacing: 0.02em;
		vertical-align: 1px;
		color: #2b2f35;
		background: #b4bac4;
		border: 1px solid #b4bac4;
	}
	/* beside a page's title */
	.pin.big {
		margin-left: 10px;
		padding: 1px 7px;
		font-size: 13px;
		line-height: 20px;
		border-radius: 6px;
		vertical-align: 5px;
	}
	.pin.gc {
		color: #4a3a06;
		background: var(--gold, #d4af37);
		border-color: var(--gold, #d4af37);
	}
	.pin.partial {
		background: transparent;
		color: var(--muted);
		border-style: dashed;
	}
	.pin.gc.partial {
		color: var(--gold-text, #8f6f0c);
	}
</style>
