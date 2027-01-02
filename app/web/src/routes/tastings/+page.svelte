<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { setParams } from '#lib/url.ts';
	import RegionName from '#lib/components/RegionName.svelte';
	import { regionLabel } from '#lib/regions.svelte.ts';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import FilterBar from '#lib/components/FilterBar.svelte';
	import MultiSelect from '#lib/components/MultiSelect.svelte';
	import JournalCards from '#lib/components/tastings/JournalCards.svelte';
	import TastingMap from '#lib/components/tastings/TastingMap.svelte';
	import TastingTable from '#lib/components/tastings/TastingTable.svelte';
	import TastingTrends from '#lib/components/tastings/TastingTrends.svelte';
	import YearInWine from '#lib/components/tastings/YearInWine.svelte';
	import HomeMap from '#lib/components/home/HomeMap.svelte';
	import { JOURNAL, wholeJournal } from '#lib/api/tastings.ts';
	import type { Tasting } from '#lib/api/tastings.ts';
	import {
		LIST_KEYS, PERIODS, activeCount, emptyFilters, grapeOptions, filterTastings, filterVisits, fromParams, isoDay, occasions, options, restaurantMeals,
		stats, toMarkdown, toParams, wineName
	} from '#lib/components/tastings/journal.ts';
	import type { ListKey, Period, TastingFilters } from '#lib/components/tastings/journal.ts';
	import { FALLBACK_REGION, TYPE_COLORS } from '#lib/colors.ts';
	import { links } from '#lib/links.ts';
	import { plural } from '#lib/format.ts';

	let { data } = $props();

	// Two modes: the notes as cards over the map (the default), or the tables, wide (the views below; "map" is the
	// places' map, the restaurants and homes)
	const VIEWS = [
		{ id: 'list', label: 'List' },
		{ id: 'map', label: 'Places' },
		{ id: 'trends', label: 'Trends' }
	];
	const LABELS: Record<ListKey, string> = {
		color: 'Color', region: 'Region', producer: 'Producer', appellation: 'Appellation', grape: 'Grape', vintage: 'Vintage', loc: 'Location'
	};

	const journal = $derived(data.journal);
	// The latest tastings show at once, the whole journal downloaded behind them: until it's there, no totals (they'd
	// be of those alone), nor what needs every tasting (the tables, the year, the export)
	const partial = $derived(!!journal.partial);
	let failed = $state(false);
	let attempt = $state(0);
	$effect(() => {
		void attempt;
		if (!data.journal.partial) return;
		let here = true;
		failed = false;
		wholeJournal().then(
			() => {
				if (here) invalidate(JOURNAL);
			},
			() => {
				if (here) failed = true;
			}
		);
		return () => (here = false);
	});
	const params = $derived(page.url.searchParams);
	const filters = $derived(fromParams(params));
	const view = $derived(VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'cards');
	const onMap = $derived(view === 'cards');
	// a wine pointed at (in the cards): the map flies to it
	// ...or a place (an occasion's header): the map pins it
	let pointed = $state<Tasting | null>(null);
	let pinned = $state<[number, number] | null>(null);
	let pointTimer: ReturnType<typeof setTimeout> | undefined;
	function point(t: Tasting, wait = 180) {
		clearTimeout(pointTimer);
		const go = () => ((pointed = t), (pinned = null));
		if (wait) pointTimer = setTimeout(go, wait);
		else go();
	}
	function pointPlace(where: [number, number]) {
		clearTimeout(pointTimer);
		pointTimer = setTimeout(() => (pinned = where), 180);
	}
	// the tables: back on the one last opened (this visit), the list at first
	let lastTable = $state('list');
	$effect(() => {
		if (!onMap) lastTable = view;
	});
	const selectedPlace = $derived(Number(params.get('place')) || null);

	const tastings = $derived(filterTastings(journal.tastings, filters));
	// a year in wine: the filters' wines (a region, a colour…) over every year, the year chosen there
	let yearOpen = $state(false);
	const yearTastings = $derived(
		yearOpen ? filterTastings(journal.tastings, { ...filters, period: 'all' }).flatMap((t) => (t.date ? [{ ...t, date: t.date, group: t.region === 'Unknown' ? null : t.region }] : [])) : []
	);
	const yearMeals = $derived(yearOpen ? restaurantMeals(journal) : []);
	const visits = $derived(filterVisits(journal, filters));
	const cards = $derived(occasions(journal, tastings, visits));
	// with nothing pointed at, the latest tasting shown: the latest evening's last wine
	const latest = $derived(cards.find((o) => o.wines.length)?.wines.at(-1) ?? null);
	const shownWine = $derived(pointed ?? latest);
	const focus = $derived(pinned ? { point: pinned } : shownWine ? { wineId: shownWine.wine_id, region: shownWine.region } : null);
	const s = $derived(stats(journal, tastings, visits));
	const sAll = $derived(stats(journal, journal.tastings, journal.visits));

	const locationOptions = $derived(
		options(journal.tastings, 'location', journal.visits.map((v) => journal.places[v.place_id]?.name).filter((n) => n !== undefined))
	);
	const wineLabel = $derived.by(() => {
		const t = filters.wine ? journal.tastings.find((x) => x.wine_id === filters.wine) : undefined;
		return t ? wineName(t) : `Wine #${filters.wine}`;
	});

	const setFilters = (f: TastingFilters, changes: Record<string, string | null> = {}) => setParams(changes, toParams(f, params));
	const setList = (key: ListKey, values: string[]) => setFilters({ ...filters, [key]: values });

	function setPeriod(period: Period) {
		// A custom range starts from whatever the previous period showed
		const today = isoDay(new Date());
		const from = filters.period === '30d' ? isoDay(new Date(Date.now() - 30 * 864e5)) : `${today.slice(0, 4)}-01-01`;
		setFilters({ ...filters, period, from: period === 'custom' ? filters.from || from : '', to: period === 'custom' ? filters.to || today : '' });
	}

	const regionSwatch = (r: string) => data.regionColors[r] ?? FALLBACK_REGION;
	const typeSwatch = (c: string) => TYPE_COLORS[c];

	function exportMarkdown() {
		const a = Object.assign(document.createElement('a'), {
			href: URL.createObjectURL(new Blob([toMarkdown(journal, tastings)], { type: 'text/markdown' })),
			download: `tastings_${isoDay(new Date()).replace(/-/g, '')}.md`
		});
		a.click();
		URL.revokeObjectURL(a.href);
	}

	// the figures of what's shown (the filters'), as one line; "of" the whole journal's when filtered
	const figures = $derived([
		{ label: 'Wines tasted', value: s.wines, all: sAll.wines },
		{ label: 'Producers', value: s.producers, all: sAll.producers },
		{ label: 'Unique wines', value: s.unique, all: sAll.unique },
		{ label: 'Michelin stars', value: s.stars, all: sAll.stars, gold: true }
	]);
</script>

<svelte:head><title>Tasting Notes · WineLib</title></svelte:head>

<div class="page-head">
	<div>
		<h1>Tasting Notes</h1>
		<div class="stat-tiles">
			{#each figures as k (k.label)}
				<div class="stat-tile">
					<span class="label">{k.label}</span>
					<b class="num" class:gold={!partial && k.gold && k.value}>{partial ? '…' : k.value}{!partial && k.gold && k.value ? ' ★' : ''}</b>
					{#if !partial && k.value !== k.all}<span class="sub muted">of {k.all}</span>{/if}
				</div>
			{/each}
		</div>
	</div>
	<div class="actions">
		<div class="mode" role="group" aria-label="How the notes are shown">
			<button class:on={onMap} aria-pressed={onMap} onclick={() => setParams({ view: null })} title="The notes as cards, over the map">On the map</button>
			<button class:on={!onMap} aria-pressed={!onMap} onclick={() => setParams({ view: lastTable })} title="The list, the places and the trends, the page's whole width">Tables</button>
		</div>
		<a class="btn primary" href={links.newTasting()} title="Add a tasting"><span class="plus">+</span><Icon name="glass" size={15} />Tasting</a>
		<a class="btn" href={links.newVisit()} title="Add a restaurant visit"><span class="plus">+</span><Icon name="pin" size={15} />Visit</a>
		<!-- the latest evening (its last wine, as the map shows it), to write its notes -->
		{#if latest}
			<a
				class="btn icon"
				href={links.tasting(latest.id)}
				title="The last evening's notes: {[latest.producer, latest.cuvee, latest.vintage].filter(Boolean).join(' ')}"
				aria-label="Write the last evening's notes"><Icon name="edit" size={15} /></a
			>
		{/if}
		<button class="btn" onclick={() => (yearOpen = true)} disabled={partial || !journal.tastings.length} title="Your year's wines, or restaurant meals, as dots: by month, then by region or country">A year in wine</button>
		<button class="btn" onclick={exportMarkdown} disabled={partial || !tastings.length}>↓ Export</button>
	</div>
</div>
{#if yearOpen}<YearInWine wines={yearTastings} meals={yearMeals} onclose={() => (yearOpen = false)} />{/if}

{#if onMap}
	<HomeMap full by="tasted" {focus} />
{/if}

<FilterBar
	q={filters.q}
	placeholder="Search producer, cuvée, appellation, grape, notes…"
	onq={(q) => setFilters({ ...filters, q })}
	active={activeCount(filters)}
	moreActive={[filters.producer, filters.appellation, filters.grape, filters.vintage].reduce((n, v) => n + v.length, 0)}
	onclear={() => setFilters(emptyFilters(filters.period), { place: null })}
>
	{#snippet main()}
		<MultiSelect label="Color" options={options(journal.tastings, 'color')} selected={filters.color} onchange={(v) => setList('color', v)} swatch={typeSwatch} />
		<MultiSelect label="Region" options={options(journal.tastings, 'region')} selected={filters.region} onchange={(v) => setList('region', v)} swatch={regionSwatch} format={regionLabel} />
		<MultiSelect label="Location" options={locationOptions} selected={filters.loc} onchange={(v) => setList('loc', v)} />
		<div class="period">
			<select aria-label="Period" value={filters.period} onchange={(e) => setPeriod(e.currentTarget.value as Period)}>
				{#each PERIODS as p}<option value={p.id}>{p.label}</option>{/each}
			</select>
			{#if filters.period === 'custom'}
				<input type="date" aria-label="From" value={filters.from} max={filters.to || undefined} onchange={(e) => setFilters({ ...filters, from: e.currentTarget.value })} />
				<span class="muted">–</span>
				<input type="date" aria-label="To" value={filters.to} min={filters.from || undefined} onchange={(e) => setFilters({ ...filters, to: e.currentTarget.value })} />
			{/if}
		</div>
	{/snippet}
	{#snippet more()}
		<MultiSelect label="Producer" options={options(journal.tastings, 'producer')} selected={filters.producer} onchange={(v) => setList('producer', v)} />
		<MultiSelect label="Appellation" options={options(journal.tastings, 'appellation')} selected={filters.appellation} onchange={(v) => setList('appellation', v)} />
		<MultiSelect label="Grape" options={grapeOptions(journal.tastings)} selected={filters.grape} onchange={(v) => setList('grape', v)} />
		<MultiSelect label="Vintage" options={options(journal.tastings, 'vintage')} selected={filters.vintage} onchange={(v) => setList('vintage', v)} />
	{/snippet}
	{#snippet chips()}
		{#if filters.wine}<button class="chip" onclick={() => setFilters({ ...filters, wine: null })}>{wineLabel} ✕</button>{/if}
		{#if filters.q}<button class="chip" onclick={() => setFilters({ ...filters, q: '' })}>“{filters.q}” ✕</button>{/if}
		{#each LIST_KEYS as key}
			{#each filters[key] as v}
				<button class="chip" title={LABELS[key]} onclick={() => setList(key, filters[key].filter((x) => x !== v))}>{#if key === 'region'}<RegionName name={v} />{:else}{v}{/if} ✕</button>
			{/each}
		{/each}
	{/snippet}
</FilterBar>

<!-- The cards sit on the page itself: not cards in a card -->
<div class="panel card">
	<div class="tabs" class:bare={onMap}>
		{#if onMap}
			<h2>Notes</h2>
		{:else}
			{#each VIEWS as v}
				<button class:on={view === v.id} onclick={() => setParams({ view: v.id })}>{v.label}</button>
			{/each}
		{/if}
		<span class="count muted num">
			{#if partial}{failed ? '' : 'Loading older notes…'}{:else}{plural(tastings.length, 'wine')} · {plural(cards.length, 'occasion')}{/if}
		</span>
	</div>
	<div class="body">
		{#if failed}
			<p class="muted">The older notes couldn’t be loaded. <button class="btn" onclick={() => attempt++}>Try again</button></p>
		{/if}
		{#if partial && (!cards.length || !onMap)}
			{#if !failed}<p class="muted">Loading your notes…</p>{/if}
		{:else if !cards.length}
			<div class="empty">
				<p class="muted">No notes match these filters{filters.period !== 'all' ? ` in this period` : ''}.</p>
				{#if filters.period !== 'all'}<button class="btn" onclick={() => setPeriod('all')}>Show all time</button>{/if}
			</div>
		{:else if view === 'cards'}
			<JournalCards occasions={cards} listKey={toParams(filters).toString()} regionColors={data.regionColors} onwine={(w) => point(w)} shown={pinned ? null : (shownWine?.id ?? null)} onplace={pointPlace} />
		{:else if view === 'list'}
			{#if tastings.length}
				<TastingTable {tastings} places={journal.places} regionColors={data.regionColors} />
			{:else}
				<p class="muted">Only restaurant visits here: no wines to list.</p>
			{/if}
		{:else if view === 'map'}
			<TastingMap
				{tastings}
				{visits}
				places={journal.places}
				selected={selectedPlace}
				onselect={(id) => setParams({ place: id ? String(id) : null })}
				onfilter={(name) => setFilters({ ...filters, loc: [name] }, { view: null, place: null })}
			/>
		{:else if view === 'trends'}
			<TastingTrends
				{tastings}
				{visits}
				places={journal.places}
				regionColors={data.regionColors}
				selectedRegions={filters.region}
				onregion={(regions) => setList('region', regions)}
			/>
		{/if}
	</div>
</div>

<style>
	/* on the map: a heading in place of the tables' tabs */
	.tabs.bare {
		align-items: baseline;
		padding: 12px 16px 10px;
	}
	.tabs.bare h2 {
		margin: 0;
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
		flex-wrap: nowrap; /* one column of the card's width: its tiles scroll in it, on a phone */
		align-items: stretch;
		gap: 10px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.btn.primary:hover {
		color: var(--on-accent);
		filter: brightness(1.05);
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.page-head h1 {
		margin: 0;
	}
	.stat-tile b.gold {
		color: var(--gold-text);
	}
	.period {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.period select,
	.period input {
		padding: 6px 8px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--surface);
	}
	.period select {
		border-color: var(--accent);
		cursor: pointer;
	}
	.tabs {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;
		padding: 8px 10px 0;
		border-bottom: 1px solid var(--border);
	}
	.tabs button {
		border: none;
		background: none;
		padding: 8px 12px;
		cursor: pointer;
		color: var(--muted);
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
	}
	.tabs button.on {
		color: var(--text);
		border-bottom-color: var(--accent);
		font-weight: 600;
	}
	.count {
		margin-left: auto;
		font-size: 12px;
		padding: 0 8px;
	}
	.body {
		padding: 16px;
	}
	.empty {
		text-align: center;
		padding: 30px 0;
	}
	.empty p {
		margin: 0 0 12px;
	}
	@media (max-width: 760px) {
		.body {
			padding: 12px;
		}
		.count {
			width: 100%;
			order: 10;
			margin: 0;
			padding: 4px 4px 8px;
		}
	}
</style>
