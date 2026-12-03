<script lang="ts">
	/** A small badge for a cru: gold "GC" for a grand cru, silver "1er" for a premier cru; `big` beside a page's title.
	 *  The badge or the words, never both: none after a `name` that says its rank already ("Santenay Premier Cru") */
	let { cru, big = false, name }: { cru: number | null | undefined; big?: boolean; name?: string } = $props();
	const SAYS = /\b(?:premier|1er|grand)\s+cru\b/i;
</script>

{#if (cru === 1 || cru === 2) && !(name && SAYS.test(name))}
	<span class="pin" class:gc={cru === 2} class:big title="{cru === 2 ? 'Grand Cru' : 'Premier Cru'}"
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
</style>
