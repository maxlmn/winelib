<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { setParams } from '#lib/url.ts';
	import { page } from '$app/state';
	import type { PlaceRow } from '#lib/api/directory.ts';
	import DirectoryFilters from '#lib/components/directory/DirectoryFilters.svelte';
	import PlaceTable from '#lib/components/directory/PlaceTable.svelte';
	import PlacesMap from '#lib/components/directory/PlacesMap.svelte';
	import { applyFacets, facetOptions, readSelection, textMatch } from '#lib/components/directory/facets.ts';
	import type { Facet } from '#lib/components/directory/facets.ts';
	import { links } from '#lib/links.ts';
	import { appSettings } from '#lib/settings.svelte.ts';
	import { plural } from '#lib/format.ts';
	import Stars from '#lib/components/directory/Stars.svelte';
	import { fmtDay } from '#lib/components/tastings/journal.ts';

	let { data } = $props();

	const starLabel = (n: number) => (n ? `${n} star${n === 1 ? '' : 's'}` : 'No star');

	const FACETS: Facet<PlaceRow>[] = [
		{ key: 'country', label: 'Country', values: (p) => [p.country] },
		{ key: 'city', label: 'City', values: (p) => [p.city] },
		{ key: 'type', label: 'Type', values: (p) => [p.type] },
		{ key: 'stars', label: 'Michelin', values: (p) => [starLabel(p.stars)] }
	];
	// Two modes: the places over their map (the default), or the table, the page's whole width (view=list)

	const all = $derived(data.places);
	const params = $derived(page.url.searchParams);
	const q = $derived(params.get('q') ?? '');
	const visited = $derived(params.get('visited') === '1');
	const onMap = $derived(params.get('view') !== 'list');
	// a place chosen in the column's list or on the map: the map flies to it, its card open there
	let selectedId = $state<number | null>(null);
	let pointTimer: ReturnType<typeof setTimeout> | undefined;
	function point(id: number, wait = 0) {
		clearTimeout(pointTimer);
		if (wait) pointTimer = setTimeout(() => (selectedId = id), wait);
		else selectedId = id;
	}
	const selection = $derived(readSelection(params, FACETS));

	const base = $derived(all.filter((p) => textMatch(q, p.name, p.city, p.notes) && (!visited || p.visits > 0)));
	const shown = $derived(applyFacets(base, FACETS, selection));
	// the column's list: the most visited first (the default), the latest visited, or by name (?sort=, as the filters)
	const SORTS = [
		['visits', 'Visits'],
		['latest', 'Latest visit'],
		['name', 'Name']
	] as const;
	const sortBy = $derived(SORTS.some(([k]) => k === params.get('sort')) ? params.get('sort')! : 'visits');
	const byName = (a: PlaceRow, b: PlaceRow) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
	const listed = $derived(
		[...shown].sort((a, b) =>
			sortBy === 'name'
				? byName(a, b)
				: sortBy === 'latest'
					? (b.last_visit ?? '').localeCompare(a.last_visit ?? '') || byName(a, b)
					: b.visits - a.visits || (b.last_visit ?? '').localeCompare(a.last_visit ?? '') || byName(a, b)
		)
	);
	// the list a hundred at a time (?page=): any filter or sort starts again from the first
	const PER_PAGE = 100;
	const pages = $derived(Math.max(1, Math.ceil(listed.length / PER_PAGE)));
	const pageNo = $derived(Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page'))) || 1)));
	const from = $derived((pageNo - 1) * PER_PAGE);
	const filterBy = (changes: Parameters<typeof setParams>[0]) => setParams({ page: null, ...changes });
	let panel = $state<HTMLElement>();
	function turnTo(n: number) {
		setParams({ page: n > 1 ? String(n) : null });
		panel?.scrollIntoView({ block: 'start' });
	}
	const facets = $derived(FACETS.map((facet) => ({ facet, options: facetOptions(base, FACETS, selection, facet) })));
	const visitedCount = $derived(all.filter((p) => p.visits > 0).length);

	function addFilter(key: string, value: string) {
		if (!selection[key].includes(value)) filterBy({ [key]: [...selection[key], value] });
	}

	const clearAll = () => filterBy({ q: null, visited: null, ...Object.fromEntries(FACETS.map((f) => [f.key, null])) });
</script>

<svelte:head><title>Places · WineLib</title></svelte:head>

<div class="page-head">
	<h1>Places</h1>
	<div class="actions">
		<div class="mode" role="group" aria-label="How the places are shown">
			<button class:on={onMap} aria-pressed={onMap} onclick={() => setParams({ view: null })} title="Your places as a list, over their map">On the map</button>
			<button class:on={!onMap} aria-pressed={!onMap} onclick={() => setParams({ view: 'list' })} title="The table, the page's whole width">Tables</button>
		</div>
		<a class="btn icon primary" href={links.newVisit()} title="Add a visit" aria-label="Add a visit"><span class="plus">+</span><Icon name="pin" size={15} /></a>
		<a class="btn icon" href={links.newPlace()} title="Add a place" aria-label="Add a place"><span class="plus">+</span><Icon name="home" size={15} /></a>
	</div>
</div>

<DirectoryFilters
	{q}
	placeholder="Search name, city, notes…"
	{facets}
	{selection}
	extraActive={visited}
	onsearch={(v) => filterBy({ q: v })}
	onselect={(key, values) => filterBy({ [key]: values })}
	onclear={clearAll}
>
	{#snippet extra()}
		<div class="seg">
			<button class:on={!visited} onclick={() => filterBy({ visited: null })}>All</button>
			<button class:on={visited} onclick={() => filterBy({ visited: '1' })}>Visited <span class="num">{visitedCount}</span></button>
		</div>
	{/snippet}
</DirectoryFilters>

{#if onMap}
	<PlacesMap rows={shown} full bind:selectedId />
{/if}

<div class="panel card" bind:this={panel}>
	<div class="tabs">
		<h2>{onMap ? 'Places' : 'Table'}</h2>
		{#if onMap}
			<label class="sort">
				<span class="muted">Sort</span>
				<select value={sortBy} onchange={(e) => filterBy({ sort: e.currentTarget.value === 'visits' ? null : e.currentTarget.value })}>
					{#each SORTS as [k, label] (k)}<option value={k}>{label}</option>{/each}
				</select>
			</label>
		{/if}
		<span class="count muted num">
			{shown.length === all.length ? `${all.length} places` : `${shown.length} of ${all.length} places`}
		</span>
	</div>
	{#if !shown.length}
		<p class="muted empty">No places match these filters.</p>
	{:else if onMap}
		<!-- a place a line: clicked (or hovered, Settings › Map) the map flies to it -->
		<ul class="places">
			{#each listed.slice(from, from + PER_PAGE) as p (p.id)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
				<li
					class:shown={selectedId === p.id}
					class:unlocated={p.lat === null || p.lng === null}
					onpointerenter={(e) => e.pointerType === 'mouse' && appSettings.map_follow === 'hover' && p.lat !== null && point(p.id, 180)}
					onclick={(e) => !(e.target as HTMLElement).closest('a, button') && p.lat !== null && point(p.id)}
				>
					<div class="p-main">
						<a href={links.place(p.id)}>{p.name}</a>
						<Stars n={p.stars} />
						<div class="muted p-sub">{[p.type, p.city, p.country].filter(Boolean).join(' · ')}</div>
					</div>
					<div class="muted num p-visits">
						{p.visits ? plural(p.visits, 'visit') : 'not visited'}
						{#if p.last_visit}<div class="p-last">{fmtDay(p.last_visit)}</div>{/if}
					</div>
				</li>
			{/each}
		</ul>
		{#if pages > 1}
			<nav class="pager" aria-label="Pages of places">
				<button class="btn" disabled={pageNo === 1} onclick={() => turnTo(pageNo - 1)}>← Previous</button>
				<span class="muted num">{from + 1}–{Math.min(from + PER_PAGE, listed.length)} of {listed.length}</span>
				<button class="btn" disabled={pageNo === pages} onclick={() => turnTo(pageNo + 1)}>Next →</button>
			</nav>
		{/if}
	{:else}
		<PlaceTable rows={shown} onfilter={(key, value) => addFilter(key, value)} />
	{/if}
</div>

<style>
	.actions {
		display: flex;
		gap: 8px;
	}
	.tabs {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 8px 10px 0;
		border-bottom: 1px solid var(--border);
	}
	.count {
		margin-left: auto;
		font-size: 12px;
	}
	.empty {
		padding: 16px;
		margin: 0;
	}
	.tabs h2 {
		margin: 0;
		padding: 4px 6px 8px;
		font-size: 15px;
	}
	.mode {
		display: inline-flex;
		border: 1px solid var(--border);
		border-radius: 8px;
		overflow: hidden;
	}
	.mode button {
		border: none;
		background: none;
		padding: 6px 11px;
		font: inherit;
		font-size: 13px;
		cursor: pointer;
		color: var(--muted);
	}
	.mode button.on {
		background: var(--accent);
		color: var(--on-accent);
	}
	/* in the column over the map: the title, its buttons on a line of their own under it */
	:global(html.map-full) .page-head {
		flex-direction: column;
		align-items: stretch;
		gap: 10px;
	}
	.panel {
		scroll-margin-top: calc(var(--nav-h, 0px) + 40px); /* clear of a phone's bar and the page's handle */
	}
	.pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 10px 12px 12px;
		border-top: 1px solid var(--border);
		font-size: 12px;
	}
	/* the places in the column: a line each, the one on the map tinted */
	.places {
		list-style: none;
		margin: 0;
		padding: 6px 8px 10px;
	}
	.places li {
		display: flex;
		align-items: baseline;
		gap: 10px;
		padding: 7px 8px;
		border-radius: 6px;
		font-size: 13px;
		cursor: pointer;
		transition: background 0.15s;
	}
	.places li + li {
		border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
	}
	.places li:hover {
		background: color-mix(in srgb, var(--accent) 5%, transparent);
	}
	.places li.shown {
		background: color-mix(in srgb, var(--accent) 10%, transparent);
	}
	/* no coordinates: not on the map */
	.places li.unlocated {
		cursor: default;
	}
	.p-main {
		flex: 1;
		min-width: 0;
	}
	.p-sub {
		font-size: 12px;
	}
	.p-visits {
		flex: none;
		font-size: 12px;
	}
	.sort {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-left: 10px;
		font-size: 12px;
	}
	.sort select {
		padding: 3px 6px;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: var(--surface);
		font: inherit;
		color: inherit;
	}
	.p-visits {
		text-align: right;
	}
	.p-last {
		font-size: 11px;
	}
</style>
