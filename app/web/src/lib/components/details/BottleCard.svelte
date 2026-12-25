<script lang="ts">
	/** A bottle of the wine, a card on its page above the Cellar card (a cellar line clicked: /wines/N?bottle=M): how
	 * many and where, paid and worth, the shelf, taking some out, market prices and what happened to them; ✕ closes it */
	import { appSettings, integrations } from '#lib/settings.svelte.ts';
	import { messageOf, request } from '#lib/api/http.ts';
	import { goto, invalidateAll } from '$app/navigation';
	import ActionMenu from '#lib/components/ActionMenu.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { fmtDate } from '#lib/components/details/wine.ts';
	import { links } from '#lib/links.ts';
	import Change from '#lib/components/Change.svelte';
	import BottleEnd from '#lib/components/BottleEnd.svelte';
	import BottleShelf from '#lib/components/details/BottleShelf.svelte';
	import { formatName } from '#lib/wineList.ts';
	import { amount, pct, money, today } from '#lib/format.ts';
	import { loadOptions } from '#lib/api/forms.ts';
	import type { BottleDetail, OutKind, WineDetail } from '#lib/api/details.ts';

	interface Props {
		b: BottleDetail;
		wine: WineDetail;
	}

	let { b, wine }: Props = $props();

	// The title in words: "1 bottle", "3 half bottles", "2 magnums", "4 50 cl bottles"; "2 bottles, finished" once none are left
	const what = $derived.by(() => {
		const name = formatName(b.bottle_size).toLowerCase();
		const noun = !name ? 'bottle' : name.endsWith(' cl') ? `${name} bottle` : name;
		const n = b.qty || gone || 1; // finished: how many there were
		return `${n} ${noun}${n === 1 ? '' : 's'}${b.qty ? '' : ', finished'}`;
	});

	const purchase = $derived(
		b.price ? `${amount(b.price, b.currency)}${b.currency !== appSettings.currency && b.price_base ? ` · ${money(b.price_base)}` : ''}` : 'N/A'
	);

	const bought = $derived([b.vendor, b.provenance && b.provenance !== b.vendor ? b.provenance : null, b.purchase_date && fmtDate(b.purchase_date)].filter(Boolean).join(', '));

	// The market price sources set up (Settings › Integrations), named on the button while it asks
	const priceSources = $derived(integrations.list.filter((i) => i.configured && ['bordeaux_index', 'winelabs'].includes(i.id)).map((i) => i.name).join(' / '));
	// Market price by the wine's LWIN: Bordeaux Index when your BI portfolio holds it, else WineLabs.ai (see app/api/tasks/update_market_prices.py).
	// Asked for this bottle and every other one of the wine in the cellar, shown for a look, saved on Save.
	type Proposal = {
		bottle_id: number;
		this: boolean;
		location: string | null;
		bottle_size: string | null;
		qty: number;
		currency: string | null;
		old: number | null;
		old_date: string | null;
		old_source: string | null;
		new: number | null;
		source: string | null;
	};
	let fetching = $state(false);
	let saving = $state(false);
	let priceMessage = $state('');
	let proposals = $state<Proposal[] | null>(null);
	const toSave = $derived((proposals ?? []).filter((p) => p.new !== null));
	const change = (p: Proposal) => (p.old && p.new !== null ? pct(p.old, p.new) : null);

	async function fetchPrice() {
		fetching = true;
		priceMessage = '';
		proposals = null;
		try {
			const body = await request<{ message?: string; found?: boolean; prices: Proposal[] }>(`/api/bottles/${b.id}/market-price`, { method: 'POST' });
			if (body.message) priceMessage = body.message;
			if (body.found) proposals = body.prices;
		} catch (e) {
			priceMessage = messageOf(e);
		} finally {
			fetching = false;
		}
	}

	// Bottles that left other than by being drunk: gifted, sold, broken...; taken off the count, put back if undone
	const KINDS: { id: OutKind; label: string; past: string; note: string }[] = [
		{ id: 'gifted', label: 'Gifted', past: 'Gifted', note: 'To whom?' },
		{ id: 'sold', label: 'Sold', past: 'Sold', note: 'To whom, where?' },
		{ id: 'broken', label: 'Broken', past: 'Broken', note: 'What happened?' },
		{ id: 'other', label: 'Other', past: 'Gone', note: 'What happened to it?' }
	];
	const kindOf = (id: OutKind) => KINDS.find((k) => k.id === id) ?? KINDS[3];
	let out = $state<{ kind: OutKind; qty: number; date: string; note: string; price: number | null } | null>(null);
	let outError = $state('');
	function startOut() {
		outError = '';
		move = null;
		out = { kind: 'gifted', qty: 1, date: today(), note: '', price: null };
	}
	async function saveOut() {
		if (!out) return;
		outError = '';
		try {
			await request(`/api/bottles/${b.id}/out`, { method: 'POST', body: { ...out, price: out.kind === 'sold' ? out.price : null } });
			out = null;
			await invalidateAll();
		} catch (e) {
			outError = messageOf(e);
		}
	}
	async function undoOut(id: number) {
		outError = '';
		try {
			await request(`/api/bottles/${b.id}/out/${id}`, { method: 'DELETE' });
			await invalidateAll();
		} catch (e) {
			outError = messageOf(e);
		}
	}
	// Some of a case put in another place: the rest stays here (POST /api/bottles/N/move)
	let move = $state<{ qty: number; location: string } | null>(null);
	let moving = $state(false);
	let moveError = $state('');
	let moved = $state<{ qty: number; location: string; id: number } | null>(null);
	let locations = $state<string[]>([]);
	function startMove() {
		moveError = '';
		moved = null;
		out = null;
		move = { qty: 1, location: '' };
		// only suggestions: typed by hand if they can't be had
		loadOptions(fetch).then((o) => (locations = o.locations), () => {});
	}
	async function saveMove() {
		if (!move || moving) return;
		moving = true;
		moveError = '';
		try {
			const { qty } = move;
			const location = move.location.trim();
			const r = await request<{ id: number; left: number }>(`/api/bottles/${b.id}/move`, { method: 'POST', body: { qty, location } });
			move = null;
			// all of them joined the same purchase there: this line is gone, on to that one
			if (!r.left && r.id !== b.id) await goto(links.wineBottle(wine.id, r.id), { replace: true, reset: false, refreshAll: true });
			else {
				moved = r.left ? { qty, location, id: r.id } : null;
				await invalidateAll();
			}
		} catch (e) {
			moveError = messageOf(e);
		} finally {
			moving = false;
		}
	}
	// What happened to the bottles that left other than by being drunk (gifted, sold, broken...), newest first: the
	// ones drunk are the wine's tastings, below
	const story = $derived(
		b.events
			.map((e) => ({ key: `e${e.id}`, date: e.date, event: e }))
			.sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''))
	);
	const gone = $derived(b.drunk.length + b.events.reduce((n, e) => n + e.qty, 0));

	async function savePrices() {
		saving = true;
		try {
			const prices = toSave.map((p) => ({ bottle_id: p.bottle_id, price: p.new, source: p.source }));
			await request(`/api/bottles/${b.id}/market-price/save`, { method: 'POST', body: { prices } });
			proposals = null;
			priceMessage = '';
			await invalidateAll();
		} catch (e) {
			priceMessage = messageOf(e);
		} finally {
			saving = false;
		}
	}
</script>

<section class="card bottle" id="bottle-card" aria-label="This bottle">
	<div class="line1">
		<div class="what">
			{#if b.qty || gone}
				<span class="ends" aria-label="{b.qty} in the cellar{gone ? `, ${gone} gone` : ''}">
					{#each { length: b.qty } as _, i (i)}<BottleEnd region={wine.region_color} color={wine.color} format={b.bottle_size} size={14} title="In the cellar" />{/each}
					{#each { length: gone } as _, i (`g${i}`)}<span class="gone"><BottleEnd region={wine.region_color} color={wine.color} format={b.bottle_size} size={14} title="Gone" /></span>{/each}
				</span>
			{/if}
			<b>{what}</b>
			{#if b.location && b.location !== 'Consumed'}<!-- Consumed: a bottle recorded only for a tasting, no place -->
				<span class="sep">·</span>
				<a class="where" href={links.cellar({ loc: b.location, view: 'shelves' })} title="See it on the shelf map">
					{b.qty ? 'In' : 'Was in'} {b.location}{b.location_group !== b.location ? ` · ${b.location_group}` : ''}
				</a>
			{/if}
		</div>
		<!-- as on the wine's header: the one to hand (Drink, while there's one left), the rest in the ⋯ menu -->
		<div class="acts">
			<ActionMenu>
				{#if b.qty}<button class="menu-item" role="menuitem" onclick={startMove} disabled={!!move}><Icon name="pin" size={15} />{b.qty > 1 ? 'Move some to another place' : 'Move to another place'}</button>{/if}
				{#if b.qty}<button class="menu-item" role="menuitem" onclick={startOut} disabled={!!out}><Icon name="bottle" size={15} />Take some out (gifted, sold…)</button>{/if}
				<a class="menu-item" role="menuitem" href={links.editBottle(b.id)}><Icon name="edit" size={15} />Edit bottle</a>
			</ActionMenu>
			{#if b.qty}<a class="btn icon primary" href={links.newTasting({ bottle_id: b.id })} title="Drink it: a tasting" aria-label="Drink it"><Icon name="glass" size={15} /></a>{/if}
			<a class="btn icon close" href={links.wine(wine.id)} data-sveltekit-reset="false" title="Close" aria-label="Close this bottle">✕</a>
		</div>
	</div>
	<div class="line2">
		<span><span class="k">Paid</span> <span class="num">{purchase}</span>{#if bought}{' '}<span class="muted">({bought})</span>{/if}</span>
		<span class="sep">·</span>
		<span>
			<span class="k">Market</span>
			{#if b.last_price}
				<span class="num" title={[b.last_price_source, b.last_price_date && `as of ${fmtDate(b.last_price_date)}`].filter(Boolean).join(', ')}>{amount(b.last_price, b.currency)}</span>
				{#if b.change_pct !== null}<span class="change"><Change value={b.change_pct} /></span>{/if}
			{:else}<span class="muted">–</span>{/if}
			{#if wine.lwin && priceSources}
				<button class="fetch" disabled={fetching || saving} onclick={fetchPrice} title="Ask {priceSources}">
					{fetching ? 'asking…' : b.last_price ? 'refresh' : 'fetch'}
				</button>
			{:else if !wine.lwin && priceSources}
				<a class="fetch" href={links.editWine(wine.id)} title="No LWIN on this wine: add one to fetch a market price">add an LWIN</a>
			{/if}
		</span>
	</div>
	{#if priceMessage}<p class="msg small">{priceMessage}</p>{/if}
	{#if b.shelf && b.qty && b.shelf.bins.length > 1}<div class="shelf"><BottleShelf shelf={b.shelf} /></div>{/if}<!-- a place on its own (Away): no shelf to show -->
	{#if moved}
		<p class="small" role="status">
			{moved.qty} moved to <a href={links.wineBottle(wine.id, moved.id)} data-sveltekit-reset="false">{moved.location}</a>
		</p>
	{/if}
	{#if move}
		<form class="out" onsubmit={(e) => { e.preventDefault(); saveMove(); }}>
			<div class="fields">
				{#if b.qty > 1}
					<label><span class="label">How many</span><input type="number" min="1" max={b.qty} required bind:value={move.qty} /></label>
				{/if}
				<label class="note"><span class="label">To</span><input list="move-locations" required bind:value={move.location} placeholder="Bin or place, e.g. H3" /></label>
				<datalist id="move-locations">
					{#each locations.filter((l) => l !== b.location) as l (l)}<option value={l}></option>{/each}
				</datalist>
			</div>
			{#if b.qty > 1}
				<p class="small muted">
					{b.qty - (move.qty || 0) > 0 ? `${b.qty - (move.qty || 0)} stay${b.qty - (move.qty || 0) === 1 ? 's' : ''} in ${b.location ?? 'the cellar'}` : 'All of them move'}
				</p>
			{/if}
			<div class="buttons">
				<button class="btn primary" disabled={moving}>{moving ? 'Moving…' : `Move ${move.qty > 1 ? `${move.qty} bottles` : b.qty > 1 ? '1 bottle' : 'it'}`}</button>
				<button type="button" class="btn" onclick={() => (move = null)}>Cancel</button>
				{#if moveError}<span class="msg" role="alert">{moveError}</span>{/if}
			</div>
		</form>
	{/if}
	{#if out}
		<form class="out" onsubmit={(e) => { e.preventDefault(); saveOut(); }}>
			<div class="seg" role="group" aria-label="What happened">
				{#each KINDS as k (k.id)}
					<button type="button" class:on={out.kind === k.id} onclick={() => out && (out.kind = k.id)}>{k.label}</button>
				{/each}
			</div>
			<div class="fields">
				{#if b.qty > 1}
					<label><span class="label">How many</span><input type="number" min="1" max={b.qty} bind:value={out.qty} /></label>
				{/if}
				<label><span class="label">When</span><input type="date" bind:value={out.date} /></label>
				{#if out.kind === 'sold'}
					<label><span class="label">For, a bottle ({b.currency ?? appSettings.currency})</span><input type="number" min="0" step="any" bind:value={out.price} placeholder="Optional" /></label>
				{/if}
				<label class="note"><span class="label">Note</span><input bind:value={out.note} placeholder={kindOf(out.kind).note} /></label>
			</div>
			<div class="buttons">
				<button class="btn primary">Take {out.qty > 1 ? `${out.qty} bottles` : 'it'} out</button>
				<button type="button" class="btn" onclick={() => (out = null)}>Cancel</button>
				{#if outError}<span class="msg">{outError}</span>{/if}
			</div>
		</form>
	{:else if outError}
		<p class="msg" role="alert">{outError}</p><!-- an undo that failed -->
	{/if}
	{#if proposals}
		<div class="proposal">
			<div class="label">New market prices · check before saving</div>
			<div class="table-wrap">
				<table>
					<thead>
						<tr><th>Bottle</th><th class="r">Now</th><th class="r">New</th><th class="r">Change</th><th>Source</th></tr>
					</thead>
					<tbody>
						{#each proposals as p (p.bottle_id)}
							<tr class:this={p.this}>
								<td>
									{#if p.this}<b>This bottle</b>{:else}<a href={links.wineBottle(wine.id, p.bottle_id)} data-sveltekit-reset="false">{p.qty}× {p.bottle_size ?? '75cl'} @ {p.location ?? '?'}</a>{/if}
									{#if p.this}<span class="muted"> · {p.qty}× {p.bottle_size ?? '75cl'}</span>{/if}
								</td>
								<td class="r num">
									{p.old ? amount(p.old, p.currency) : '–'}
									{#if p.old_date}<div class="muted small">{fmtDate(p.old_date)}{p.old_source ? ` · ${p.old_source}` : ''}</div>{/if}
								</td>
								<td class="r num">{amount(p.new, p.currency)}</td>
								<td class="r num">
									<Change value={change(p)} />
								</td>
								<td class="muted">{p.source ?? 'not found: kept'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<div class="buttons">
				<button class="btn primary" disabled={saving || !toSave.length} onclick={savePrices}>
					{saving ? 'Saving…' : `Save ${toSave.length} price${toSave.length === 1 ? '' : 's'}`}
				</button>
				<button class="btn" disabled={saving} onclick={() => (proposals = null)}>Cancel</button>
			</div>
		</div>
	{/if}
	{#if story.length}
		<div class="story">
			<div class="label">What happened to {story.reduce((n, s) => n + (s.event?.qty ?? 1), 0) > 1 ? 'them' : 'it'}</div>
			<ul>
				{#each story as s (s.key)}
					<li>
						<span class="when num">{s.date ? fmtDate(s.date) : 'Undated'}</span>
						{#if s.event}
							<span class="what {s.event.kind}">{kindOf(s.event.kind).past}{s.event.qty > 1 ? ` ×${s.event.qty}` : ''}</span>
							{#if s.event.note}<span>{s.event.note}</span>{/if}
							{#if s.event.price}<span class="muted num">{amount(s.event.price, s.event.currency)}</span>{/if}
							<button class="undo" onclick={() => s.event && undoOut(s.event.id)} title="Put {s.event.qty > 1 ? 'them' : 'it'} back in the cellar">Undo</button>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<style>
	/* a card as the page's others, a little apart from the next */
	.bottle {
		padding: 14px 18px;
		margin-bottom: 14px;
		font-size: 13px;
	}
	.close {
		font-size: 13px;
		color: var(--muted);
	}
	/* how many and where, the ⋯ and the glass at the right */
	.line1 {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		min-width: 0;
		font-size: 15px;
	}
	.ends {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 3px;
	}
	.ends .gone {
		display: inline-flex;
		opacity: 0.3;
	}
	.sep {
		color: var(--muted);
	}
	.where {
		font-size: 13px;
		color: var(--muted);
	}
	.where:hover {
		color: var(--accent);
	}
	.acts {
		display: flex;
		align-items: center;
		gap: 6px;
		flex: none;
	}
	/* paid and worth */
	.line2 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px 8px;
		margin-top: 4px;
	}
	.line2 .num {
		font-weight: 600;
	}
	.k {
		color: var(--muted);
		margin-right: 2px;
	}
	.change {
		font-size: 12px;
		margin-left: 4px;
	}
	.fetch {
		margin-left: 6px;
		padding: 0;
		border: none;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: 12px;
		cursor: pointer;
	}
	.fetch:disabled {
		color: var(--muted);
		cursor: default;
	}
	.small {
		font-size: 12px;
		margin: 4px 0 0;
	}
	.shelf {
		margin-top: 10px;
	}
	.label {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}

	.out {
		margin-top: 12px;
		padding: 12px 14px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--surface);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.seg {
		display: inline-flex;
		align-self: flex-start;
		border: 1px solid var(--border);
		border-radius: 8px;
		overflow: hidden;
	}
	.seg button {
		border: none;
		background: var(--surface);
		padding: 6px 12px;
		font: inherit;
		font-size: 13px;
		color: var(--muted);
		cursor: pointer;
	}
	.seg button.on {
		background: var(--accent);
		color: var(--on-accent);
	}
	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 14px;
	}
	.fields label {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.fields .note {
		flex: 1 1 220px;
	}
	.fields input {
		padding: 6px 9px;
		border: 1px solid var(--border);
		border-radius: 7px;
		background: var(--surface);
		font: inherit;
		font-size: 13px;
		color: inherit;
	}
	.fields input[type="number"] {
		width: 110px;
	}
	.out .buttons {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.story {
		margin-top: 12px;
		padding-top: 10px;
		border-top: 1px solid var(--border);
	}
	.story ul {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
		font-size: 13px;
	}
	.story li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 10px;
		padding: 4px 0;
	}
	.story .when {
		width: 96px;
		color: var(--muted);
	}
	.what {
		font-weight: 600;
	}
	.what.drunk {
		color: var(--up, #2e7d57);
	}
	.what.broken {
		color: var(--down);
	}
	.undo {
		margin-left: auto;
		border: none;
		background: none;
		padding: 0;
		font-size: 12px;
		color: var(--muted);
		cursor: pointer;
	}
	.undo:hover {
		color: var(--accent);
	}
	.msg {
		color: #c0392b;
	}
	.proposal {
		margin-top: 12px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 12px;
	}
	.table-wrap {
		overflow-x: auto;
		margin: 8px 0 12px;
	}
	.proposal table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	.proposal th {
		text-align: left;
		font-weight: 500;
		font-size: 12px;
		color: var(--muted);
		padding: 4px 8px;
		border-bottom: 1px solid var(--border);
	}
	.proposal td {
		padding: 6px 8px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
		white-space: nowrap;
	}
	.proposal .r {
		text-align: right;
	}
	.proposal .small {
		font-size: 11px;
	}
	.proposal tr.this td {
		background: var(--surface-2);
	}
	.buttons {
		display: flex;
		gap: 8px;
	}
</style>
