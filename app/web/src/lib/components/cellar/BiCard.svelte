<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { ask, tell } from '#lib/ask.svelte.ts';
	import Change from '#lib/components/Change.svelte';
	import { gbp, pct, plural } from '#lib/format.ts';
	import { links } from '#lib/links.ts';
	import BiDetails, { type DetailLine } from '#lib/components/cellar/BiDetails.svelte';

	/** The Bordeaux Index line of the storage card holding your BI bottles (Settings › Bordeaux Index location): BI's
	 * valuation of them against yours, and what doesn't match, each with its fix (GET /api/bordeaux-index). */
	type Line = DetailLine & { app: { fix: [number, string][] } };
	type AppOnly = { bottle_id: number; producer: string; cuvee: string; vintage: string; qty: number };
	type Reply = {
		available: boolean; error: string | null; fetched?: number; lines: Line[]; app_only?: AppOnly[];
		totals: { bottles: number; cost: number; value: number; value_matched: number; app_value: number; app_bottles: number; unmatched: number; by_name: number; app_only: number } | null;
	};
	let reply = $state<Reply | null>(null);
	let loading = $state(false);
	let details = $state(false);

	async function load(refresh = false) {
		loading = true;
		try {
			reply = await fetch(`/api/bordeaux-index${refresh ? '?refresh=true' : ''}`).then((r) => r.json());
		} catch {
			reply = { available: true, error: 'The app couldn’t be reached', lines: [], totals: null };
		} finally {
			loading = false;
		}
	}
	$effect(() => {
		load();
	});

	const t = $derived(reply?.totals ?? null);
	const missing = $derived(reply?.lines.filter((l) => !l.app.bottles) ?? []);
	const byName = $derived(reply?.lines.filter((l) => l.app.match === 'name') ?? []);
	const read = $derived(reply?.fetched ? new Date(reply.fetched * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : null);

	// BI's lines the app doesn't hold, added as bottles at the BI location (BI's cost their price, its last trade their
	// market price)
	let adding = $state(false);
	async function addMissing() {
		const names = missing.map((l) => `${l.name} ${l.vintage} (${l.bottles})`).join('\n');
		if (!(await ask(`Add these to the cellar?\n\n${names}`, { title: 'From Bordeaux Index', confirmLabel: 'Add' }))) return;
		adding = true;
		try {
			const res = await fetch('/api/bordeaux-index/add-missing', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ commit: true })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(body.detail ?? `Error ${res.status}`);
			await invalidateAll();
			await load();
		} catch (e) {
			await tell(`Couldn’t add BI’s wines: ${e instanceof Error ? e.message : e}`);
		} finally {
			adding = false;
		}
	}
</script>

{#if reply && reply.available}
	<div class="bi">
		<div class="head">
			<span class="label">Bordeaux Index</span>
			{#if read}<span class="muted small">read {read}</span>{/if}
			{#if t && reply.lines.length}<button class="link small details" onclick={() => (details = true)}>Details</button>{/if}
			<button class="link small" disabled={loading} onclick={() => load(true)}>{loading ? 'Reading…' : 'Refresh'}</button>
		</div>
		{#if reply.error}
			<p class="small error">{reply.error}</p>
		{:else if t}
			<!-- the same bottles valued twice: BI's (last trade, else best bid, else cost) and yours (their market prices) -->
			<div class="values num">
				<span><span class="muted small">BI’s valuation</span> <b>{gbp(t.value_matched)}</b></span>
				<span><span class="muted small">Your valuation</span> <b>{gbp(t.app_value)}</b></span>
				{#if t.value_matched}<span title="Your valuation against BI’s"><Change value={pct(t.value_matched, t.app_value)} /></span>{/if}
			</div>
			{#if !t.unmatched && !t.app_only && !t.by_name}
				<p class="small muted">{plural(t.bottles, 'bottle')} at BI, all matched here.</p>
			{/if}
			{#if missing.length}
				<div class="issue small">
					<b>{plural(missing.length, 'line')} at BI not in the app</b>
					<button class="link" disabled={adding} onclick={addMissing}>{adding ? 'Adding…' : 'Add to the cellar'}</button>
					<ul>{#each missing as l (l.ref)}<li>{l.name} <span class="num">{l.vintage}</span> <span class="muted num">· {l.bottles}</span></li>{/each}</ul>
				</div>
			{/if}
			{#if reply.app_only?.length}
				<div class="issue small">
					<b>{plural(t.app_only, 'bottle')} here BI doesn’t list</b>
					<ul>
						{#each reply.app_only as b (b.bottle_id)}
							<li><a href={links.bottle(b.bottle_id)}>{b.producer}{b.cuvee ? ` ${b.cuvee}` : ''} <span class="num">{b.vintage}</span></a> <span class="muted num">· {b.qty}</span></li>
						{/each}
					</ul>
				</div>
			{/if}
			{#if byName.length}
				<div class="issue small">
					<b>{plural(byName.length, 'wine')} matched by name, BI’s LWIN differs</b> <span class="muted">(its page offers BI’s)</span>
					<ul>
						{#each byName as l (l.ref)}
							{#each l.app.fix as [id]}<li><a href={links.wine(id)}>{l.name} <span class="num">{l.vintage}</span></a></li>{/each}
						{/each}
					</ul>
				</div>
			{/if}
		{/if}
	</div>
	{#if t}<BiDetails open={details} lines={reply.lines} totals={t} {read} onclose={() => (details = false)} />{/if}
{/if}

<style>
	.bi {
		margin: 0 14px 12px;
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 10px;
	}
	.head button:first-of-type {
		margin-left: auto;
	}
	.label {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}
	.values {
		display: flex;
		align-items: baseline;
		gap: 18px;
		flex-wrap: wrap;
		margin-top: 6px;
	}
	.issue {
		margin-top: 8px;
	}
	.issue ul {
		margin: 4px 0 0;
		padding-left: 18px;
	}
	p {
		margin: 6px 0 0;
	}
</style>
