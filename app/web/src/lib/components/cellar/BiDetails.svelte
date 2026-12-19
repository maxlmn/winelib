<script lang="ts">
	import Change from '#lib/components/Change.svelte';
	import { gbp, pct, plural } from '#lib/format.ts';
	import { links } from '#lib/links.ts';

	/** The Bordeaux Index cellar, line by line (GET /api/bordeaux-index): what BI holds, its prices per bottle, its
	 * valuation, and the app's bottles and valuation of the same wine. Opened from the storage card's BI line. */
	export type DetailLine = {
		ref: string; name: string; vintage: string; size: string | null; bottles: number;
		cost: number | null; bid: number | null; offer: number | null; last: number | null; last_date: string | null;
		value: number | null; basis: 'last' | 'bid' | 'cost' | null;
		app: { bottles: number; value: number; match: string | null; bottle_ids: number[] };
	};
	export type DetailTotals = { bottles: number; cost: number; value: number; value_matched: number; app_value: number };

	interface Props {
		open: boolean;
		lines: DetailLine[];
		totals: DetailTotals;
		read: string | null;
		onclose: () => void;
	}
	let { open, lines, totals, read, onclose }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	type Key = 'name' | 'vintage' | 'bottles' | 'cost' | 'value' | 'app' | 'change';
	let sort = $state<{ key: Key; down: boolean }>({ key: 'value', down: true });
	const change = (l: DetailLine) => (l.value && l.app.bottles ? pct(l.value, l.app.value) : null);
	const keyOf = (l: DetailLine, k: Key): string | number | null =>
		k === 'name' ? l.name : k === 'vintage' ? l.vintage : k === 'bottles' ? l.bottles : k === 'cost' ? (l.cost ?? 0) * l.bottles
		: k === 'value' ? l.value : k === 'app' ? (l.app.bottles ? l.app.value : null) : change(l);
	const sorted = $derived.by(() => {
		const { key, down } = sort;
		return [...lines].sort((a, b) => {
			const x = keyOf(a, key), y = keyOf(b, key);
			if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1; // blanks last
			const c = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number);
			return down ? -c : c;
		});
	});
	function by(key: Key) {
		sort = { key, down: sort.key === key ? !sort.down : key !== 'name' && key !== 'vintage' };
	}
	const arrow = (key: Key) => (sort.key === key ? (sort.down ? ' ↓' : ' ↑') : '');

	const BASIS = { last: 'last trade', bid: 'best bid', cost: 'what you paid' };
	const MATCH: Record<string, string> = { lwin: 'Matched by LWIN', assortment: 'Mixed case: matched wine by wine', name: 'Matched by name; BI’s LWIN differs' };
	const paid = $derived(totals.cost);
	const inApp = $derived(lines.filter((l) => l.app.bottles));
	// BI writes an apostrophe twice (Chateau d''Yquem)
	const tidy = (name: string) => name.replace(/''/g, '’');
</script>

<dialog bind:this={dialog} class="card" aria-labelledby="bi-title" oncancel={(e) => (e.preventDefault(), onclose())}
	onclick={(e) => e.target === dialog && onclose()}>
	<header>
		<h2 id="bi-title">Bordeaux Index cellar</h2>
		<button type="button" class="link close" aria-label="Close" onclick={onclose}>✕</button>
	</header>
	<div class="summary num">
		<span><span class="muted small">Lines</span> <b>{lines.length}</b></span>
		<span><span class="muted small">Bottles</span> <b>{totals.bottles}</b></span>
		<span><span class="muted small">You paid</span> <b>{gbp(paid)}</b></span>
		<span><span class="muted small">BI’s valuation</span> <b>{gbp(totals.value)}</b>
			{#if paid}<span title="BI’s valuation against what you paid"><Change value={pct(paid, totals.value)} /></span>{/if}</span>
	</div>
	{#if inApp.length}
		<div class="summary num">
			<span class="muted small">The {plural(inApp.reduce((n, l) => n + l.bottles, 0), 'bottle')} also in the app:</span>
			<span><span class="muted small">BI’s</span> <b>{gbp(totals.value_matched)}</b></span>
			<span><span class="muted small">yours</span> <b>{gbp(totals.app_value)}</b>
				{#if totals.value_matched}<span title="Your valuation against BI’s"><Change value={pct(totals.value_matched, totals.app_value)} /></span>{/if}</span>
		</div>
	{/if}
	<p class="small muted">Per bottle in GBP. BI values a line at its last trade, else its best bid, else what you paid.{read ? ` Read at ${read}.` : ''}</p>
	<div class="scroll">
		<table class="small">
			<thead>
				<tr>
					<th><button class="sort" onclick={() => by('name')}>Wine{arrow('name')}</button></th>
					<th><button class="sort" onclick={() => by('vintage')}>Vintage{arrow('vintage')}</button></th>
					<th class="num"><button class="sort" onclick={() => by('bottles')}>Bottles{arrow('bottles')}</button></th>
					<th class="num"><button class="sort" onclick={() => by('cost')}>Paid{arrow('cost')}</button></th>
					<th class="num">Bid</th>
					<th class="num">Offer</th>
					<th class="num">Last trade</th>
					<th class="num"><button class="sort" onclick={() => by('value')}>BI value{arrow('value')}</button></th>
					<th class="num"><button class="sort" onclick={() => by('app')}>Yours{arrow('app')}</button></th>
					<th class="num"><button class="sort" onclick={() => by('change')} title="Your valuation against BI’s">±{arrow('change')}</button></th>
				</tr>
			</thead>
			<tbody>
				{#each sorted as l (l.ref)}
					{@const c = change(l)}
					<tr class:missing={!l.app.bottles}>
						<td class="name">
							{#if l.app.bottle_ids.length}<a href={links.bottle(l.app.bottle_ids[0])} onclick={onclose}>{tidy(l.name)}</a>{:else}{tidy(l.name)}{/if}
							{#if l.size && l.size !== '75cl'}<span class="muted"> · {l.size}</span>{/if}
							{#if !l.app.bottles}<span class="tag">not in the app</span>
							{:else if l.app.match && l.app.match !== 'lwin'}<span class="tag soft" title={MATCH[l.app.match]}>{l.app.match === 'name' ? 'by name' : 'mixed case'}</span>{/if}
						</td>
						<td class="num">{l.vintage}</td>
						<td class="num">{l.bottles}{#if l.app.bottles && l.app.bottles !== l.bottles}<span class="muted" title="Bottles in the app"> / {l.app.bottles}</span>{/if}</td>
						<td class="num">{gbp(l.cost)}</td>
						<td class="num">{gbp(l.bid)}</td>
						<td class="num">{gbp(l.offer)}</td>
						<td class="num" title={l.last_date ? `On ${l.last_date.slice(0, 10)}` : ''}>{gbp(l.last)}</td>
						<td class="num" title={l.basis ? `At its ${BASIS[l.basis]}` : ''}><b>{gbp(l.value)}</b>{#if l.basis && l.basis !== 'last'}<span class="muted">*</span>{/if}</td>
						<td class="num">{l.app.bottles ? gbp(l.app.value) : '–'}</td>
						<td class="num">{#if c != null}<Change value={c} />{/if}</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<td colspan="2">{plural(lines.length, 'line')}</td>
					<td class="num">{totals.bottles}</td>
					<td class="num">{gbp(paid)}</td>
					<td colspan="3"></td>
					<td class="num"><b>{gbp(totals.value)}</b></td>
					<td class="num">{gbp(totals.app_value)}</td>
					<td class="num">{#if totals.value_matched}<Change value={pct(totals.value_matched, totals.app_value)} />{/if}</td>
				</tr>
			</tfoot>
		</table>
	</div>
	<p class="small muted">* valued at its best bid or what you paid: no recent trade.</p>
</dialog>

<style>
	dialog {
		width: min(1100px, calc(100vw - 24px));
		max-height: calc(100vh - 40px);
		padding: 18px 20px;
		color: var(--text);
		display: none;
		flex-direction: column;
	}
	dialog[open] {
		display: flex;
	}
	dialog::backdrop {
		background: #0006;
	}
	header {
		display: flex;
		align-items: baseline;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	.close {
		margin-left: auto;
		font-size: 16px;
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 20px;
		margin: 10px 0 0;
	}
	.summary + .summary {
		margin-top: 4px;
	}
	p {
		margin: 4px 0;
	}
	.scroll {
		overflow: auto;
		min-height: 0;
		margin-top: 6px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: 5px 8px;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
		text-align: left;
	}
	th {
		position: sticky;
		top: 0;
		background: var(--surface);
		font-weight: 600;
		color: var(--muted);
	}
	.sort {
		border: 0;
		background: none;
		padding: 0;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.sort:hover {
		color: var(--text);
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	td.name {
		white-space: normal;
		min-width: 240px;
	}
	@media (max-width: 640px) {
		dialog {
			padding: 14px 12px;
		}
		td.name {
			min-width: 150px;
		}
	}
	tr.missing td {
		background: color-mix(in srgb, var(--down) 8%, transparent);
	}
	tfoot td {
		border-bottom: 0;
		border-top: 2px solid var(--border);
		font-weight: 600;
	}
	.tag {
		display: inline-block;
		white-space: nowrap;
		margin-left: 6px;
		padding: 0 6px;
		border-radius: 8px;
		font-size: 11px;
		background: var(--down);
		color: white;
	}
	.tag.soft {
		background: var(--surface-2);
		color: var(--muted);
		border: 1px solid var(--border);
	}
</style>
