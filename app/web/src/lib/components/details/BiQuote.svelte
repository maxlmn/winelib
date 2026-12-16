<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { tell } from '#lib/ask.svelte.ts';
	import Change from '#lib/components/Change.svelte';
	import { gbp, pct } from '#lib/format.ts';

	/** The wine's bottles held at Bordeaux Index (Settings › Bordeaux Index location): BI's market for them, per bottle in
	 * GBP (GET /api/bordeaux-index/wine/{id}). A line matched by name only offers to take BI's LWIN. */
	let { wineId }: { wineId: number } = $props();

	type Line = {
		ref: string; name: string; vintage: string; pack: number; size: string; bottles: number; url: string | null; lwin: string | null;
		cost: number | null; bid: number | null; offer: number | null; last: number | null; last_date: string | null;
		/** BI's valuation of the line (what the storage card's total adds up): `basis` per bottle times its bottles */
		value: number | null; basis: 'last' | 'bid' | 'cost' | null;
		app: { bottles: number; value: number; match: 'lwin' | 'name' | 'assortment' | null; fix: [number, string][] };
	};
	let lines = $state<Line[]>([]);
	let error = $state<string | null>(null);

	async function load() {
		try {
			const r = await fetch(`/api/bordeaux-index/wine/${wineId}`).then((r) => r.json());
			error = r.available ? r.error : null;
			lines = r.lines ?? [];
		} catch {
			error = 'Bordeaux Index couldn’t be reached';
		}
	}
	$effect(() => {
		void wineId;
		load();
	});

	let fixing = $state(false);
	async function useLwin(id: number, lwin: string) {
		fixing = true;
		try {
			const res = await fetch('/api/bordeaux-index/use-lwin', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ wine_id: id, lwin })
			});
			if (!res.ok) throw new Error(`Error ${res.status}`);
			await invalidateAll();
			await load();
		} catch (e) {
			await tell(`Couldn’t update the LWIN: ${e instanceof Error ? e.message : e}`);
		} finally {
			fixing = false;
		}
	}
	const BASIS = { last: 'last trade', bid: 'best bid, no trade yet', cost: 'your cost, no trade or bid' };
	const day = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
</script>

{#if error}
	<p class="bi muted small">Bordeaux Index: {error}</p>
{:else}
	{#each lines as l (l.ref)}
		<div class="bi">
			<div class="head">
				<span class="label">Bordeaux Index</span>
				<span class="muted small num">{l.bottles} × {l.size}{l.pack ? ` · cases of ${l.pack}` : ''}</span>
				{#if l.url}<a class="small" href={l.url} target="_blank" rel="noopener">On BI ↗</a>{/if}
			</div>
			<!-- a bottle's price, in GBP: what BI's buyers and sellers ask, the last trade (it prices the bottle here) -->
			<dl class="num">
				<div><dt>Bid</dt><dd>{gbp(l.bid)}</dd></div>
				<div><dt>Offer</dt><dd>{gbp(l.offer)}</dd></div>
				<div><dt>Last trade</dt><dd>{gbp(l.last)}{#if l.last_date}<span class="muted small when">{day(l.last_date)}</span>{/if}</dd></div>
				<div><dt>Your cost</dt><dd>{gbp(l.cost)}</dd></div>
			</dl>
			<!-- the line's share of the storage card's two valuations: BI's, and yours (the bottles' market prices) -->
			{#if l.value != null}
				<div class="values num">
					<span><span class="muted small">BI’s valuation</span> <b>{gbp(l.value)}</b> <span class="muted small">{l.bottles} × {l.basis ? BASIS[l.basis] : ''}</span></span>
					{#if l.app.bottles}
						<span><span class="muted small">Your valuation</span> <b>{gbp(l.app.value)}</b>{#if l.app.bottles !== l.bottles} <span class="muted small">{l.app.bottles} bottles</span>{/if}</span>
						{#if l.value && l.app.bottles === l.bottles}<span title="Your valuation against BI’s"><Change value={pct(l.value, l.app.value)} /></span>{/if}
					{/if}
				</div>
			{/if}
			{#if l.app.match === 'name' && l.lwin}
				<p class="small fix">
					Matched by name: BI files it under LWIN {l.lwin}.
					{#each l.app.fix as [id, own]}
						<button class="link" disabled={fixing} onclick={() => useLwin(id, l.lwin!)}>Use BI’s{own ? ` (not ${own})` : ''}</button>
					{/each}
				</p>
			{/if}
		</div>
	{/each}
{/if}

<style>
	.bi {
		margin-top: 12px;
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 10px;
		flex-wrap: wrap;
	}
	.head a {
		margin-left: auto;
	}
	.label {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 22px;
		margin: 8px 0 0;
	}
	dt {
		font-size: 11px;
		color: var(--muted);
	}
	dd {
		margin: 0;
		font-weight: 600;
	}
	.values {
		display: flex;
		align-items: baseline;
		gap: 6px 18px;
		flex-wrap: wrap;
		margin-top: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--border);
	}
	.when {
		margin-left: 6px;
		font-weight: 400;
	}
	.fix {
		margin: 8px 0 0;
	}
</style>
