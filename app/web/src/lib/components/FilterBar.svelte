<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A list's filters (the Cellar's, Tasting Notes'): the search, the filters used most, the others behind More.
	 * On a phone all of them are behind one Filters button beside the search. */
	interface Props {
		q: string;
		placeholder: string;
		onq: (q: string) => void;
		/** the filters used most, always there (a phone aside) */
		main: Snippet;
		/** the others */
		more: Snippet;
		/** how many are set among the others, and in all: said on their buttons */
		moreActive?: number;
		active?: number;
		/** a chip per value picked, each removing it */
		chips?: Snippet;
		onclear: () => void;
	}
	let { q, placeholder, onq, main, more, moreActive = 0, active = 0, chips, onclear }: Props = $props();

	let open = $state(false); // More
	let shown = $state(false); // a phone's Filters
</script>

<div class="filters card">
	<div class="find">
		<input class="search" type="search" {placeholder} aria-label={placeholder} value={q} oninput={(e) => onq(e.currentTarget.value)} />
		<button class="btn toggle phone" class:on={active} aria-expanded={shown} onclick={() => (shown = !shown)}>
			Filters{#if active}<span class="badge">{active}</span>{/if}
		</button>
	</div>
	<div class="row" class:shown>
		{@render main()}
		<button class="btn toggle more" class:on={moreActive} aria-expanded={open} onclick={() => (open = !open)}>
			{open ? 'Less' : 'More'}{#if moreActive && !open}<span class="badge">{moreActive}</span>{/if}
		</button>
		<div class="others" class:open>{@render more()}</div>
	</div>
	{#if active}
		<div class="chips">
			{@render chips?.()}
			<button class="reset" onclick={onclear}>Clear all</button>
		</div>
	{/if}
</div>

<style>
	.filters {
		padding: 12px;
		margin-bottom: 14px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		position: relative;
		z-index: 10;
	}
	.find {
		display: flex;
		gap: 8px;
	}
	.search {
		flex: 1;
		min-width: 0;
		padding: 9px 12px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--surface-2);
		outline: none;
	}
	.search:focus {
		border-color: var(--accent);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.others {
		display: none;
	}
	.others.open {
		display: contents;
	}
	.toggle {
		padding: 6px 10px;
	}
	.toggle.more {
		color: var(--muted);
	}
	.toggle.on {
		border-color: var(--accent);
	}
	.badge {
		background: var(--accent);
		color: var(--on-accent);
		border-radius: 10px;
		padding: 0 6px;
		font-size: 11px;
		font-weight: 600;
	}
	.phone {
		display: none;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	.chips :global(.chip) {
		border: none;
		border-radius: 12px;
		padding: 2px 10px;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: 12px;
		cursor: pointer;
	}
	.reset {
		border: none;
		background: none;
		color: var(--accent);
		font-size: 13px;
		cursor: pointer;
	}
	@media (max-width: 760px) {
		.phone {
			display: inline-flex;
		}
		.row {
			display: none;
		}
		.row.shown {
			display: flex;
		}
		/* all of them at once: one tap was enough */
		.toggle.more {
			display: none;
		}
		.others {
			display: contents;
		}
	}
</style>
