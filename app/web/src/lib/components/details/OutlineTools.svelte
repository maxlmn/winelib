<script lang="ts" module>
	import { ask } from '#lib/ask.svelte.ts';
	/** What to draw: an appellation's or a vineyard's own outline, or a new vineyard for a wine (`wine`) */
	export interface DrawSpec {
		kind: 'appellations' | 'vineyards';
		/** the row whose outline this is; none for a new vineyard drawn from a wine's page */
		id?: number;
		name: string;
		/** a new vineyard for this wine: created with the outline, linked to the wine and its vintages without one */
		wine?: number;
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import Combobox from '#lib/components/forms/Combobox.svelte';
	import { lookup } from '#lib/api/forms.ts';
	import type { Map as MlMap } from 'maplibre-gl';
	import type { Basemap } from '#lib/basemap.ts';

	/** Draw, edit or import an outline (routers/outlines.py) right on a page's map (DetailMap, full size): the map
	 * as it is (its zoom kept), this toolbar over it. Saved as user data, drawn on the maps like the official ones. */
	interface Props {
		map: MlMap;
		spec: DrawSpec;
		basemap: Basemap;
		/** the map has nothing of its own drawn: it moves to the wine's appellation or region (the server's frame) */
		frame?: boolean;
		/** closed: saved true when the outline was saved or removed, or the new vineyard created (its id) */
		onclose: (saved: boolean, created?: number) => void;
	}
	let { map, spec, basemap = $bindable(), frame = false, onclose }: Props = $props();

	type Polygon = { type: 'Polygon'; coordinates: number[][][] };
	type Geometry = Polygon | { type: 'MultiPolygon'; coordinates: number[][][][] };
	interface OutlineReply {
		boundary: string | null;
		custom: Geometry | null;
		official: Geometry | null;
		frame: [number, number, number, number] | null;
		/** a new vineyard: its suggested name (the cuvée) and the wine it's for */
		name?: string;
		wine?: { vineyard_id: number | null; vineyard: string | null };
	}

	let fileInput: HTMLInputElement;
	let draw: import('terra-draw').TerraDraw | null = null;
	let reply = $state<OutlineReply | null>(null);
	let mode = $state<'polygon' | 'select'>('polygon');
	let shapes = $state(0);
	let busy = $state(false);
	let message = $state('');
	// a new vineyard's name and village
	let newName = $state('');
	let village = $state('');

	const polygonsOf = (g: Geometry): number[][][][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
	// TerraDraw checks coordinate precision: 7 decimals is ~1 cm
	const round = (rings: number[][][]) => rings.map((r) => r.map(([x, y]) => [+x.toFixed(7), +y.toFixed(7)]));

	// TerraDraw wants a v4 UUID per shape; crypto.randomUUID is https/localhost only (the app runs on plain http on a
	// NAS): one from getRandomValues, there everywhere
	const uuid = () => {
		const b = crypto.getRandomValues(new Uint8Array(16));
		b[6] = (b[6] & 0x0f) | 0x40;
		b[8] = (b[8] & 0x3f) | 0x80;
		const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
		return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
	};

	function add(g: Geometry) {
		if (!draw) return;
		const features = polygonsOf(g).map((rings) => ({
			id: uuid(),
			type: 'Feature' as const,
			geometry: { type: 'Polygon' as const, coordinates: round(rings) },
			properties: { mode: 'polygon' }
		}));
		const results = draw.addFeatures(features);
		const refused = results.filter((r) => !r.valid).length;
		if (refused) message = `${refused} part${refused > 1 ? 's' : ''} couldn’t be edited here (crossing lines or holes) and ${refused > 1 ? 'were' : 'was'} left out`;
		count();
		setMode('select');
	}

	/** An imported file: the map moves to it (drawing keeps the view as it is) */
	function fit(g: Geometry) {
		const pts = polygonsOf(g).flat(2);
		const box = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
		map.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: 60, duration: 0, maxZoom: 17 });
	}

	/** Done: the drawing taken off the map first (the page may then reload or remove its map) */
	function close(saved: boolean, created?: number) {
		draw?.stop();
		draw = null;
		onclose(saved, created);
	}

	const count = () => {
		shapes = draw ? draw.getSnapshot().filter((f) => f.geometry.type === 'Polygon').length : 0;
		lieuEdited = !!lieu && drawing() !== lieuShape;
	};

	function setMode(m: 'polygon' | 'select') {
		mode = m;
		draw?.setMode(m);
	}

	onMount(() => {
		let stopped = false;
		(async () => {
			const res = await fetch(spec.id === undefined ? `/api/wines/${spec.wine}/new-vineyard` : `/api/${spec.kind}/${spec.id}/outline`);
			reply = res.ok ? await res.json() : null;
			newName = reply?.name ?? spec.name;
			const box = reply?.frame;
			if (frame && box) map.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: 60, duration: 0, maxZoom: 16 });
			const [{ TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode }, { TerraDrawMapLibreGLAdapter }] = await Promise.all([
				import('terra-draw'),
				import('terra-draw-maplibre-gl-adapter')
			]);
			if (stopped) return;
			const flags = { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } };
			draw = new TerraDraw({
				adapter: new TerraDrawMapLibreGLAdapter({ map }),
				modes: [new TerraDrawPolygonMode(), new TerraDrawSelectMode({ flags: { polygon: flags } })]
			});
			draw.start();
			draw.on('finish', () => count());
			draw.on('change', () => count());
			if (reply?.custom) add(reply.custom);
			else setMode('polygon');
		})().catch(() => (message = 'The drawing tools couldn’t be loaded'));
		return () => {
			stopped = true;
			draw?.stop();
			draw = null;
		};
	});

	function deleteSelected() {
		if (!draw) return;
		const selected = draw.getSnapshot().filter((f) => f.properties?.selected).map((f) => f.id!);
		if (!selected.length) return (message = 'Click a shape first, then delete it');
		draw.removeFeatures(selected);
		count();
	}

	async function clearAll() {
		if (draw && shapes && (await ask('Remove every shape drawn here? Nothing is saved until you click Save.', { confirmLabel: 'Remove', danger: true }))) {
			draw.clear();
			count();
			setMode('polygon');
		}
	}

	async function importFile(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		message = '';
		const res = await fetch('/api/outlines/parse', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ filename: file.name, text: await file.text() })
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) message = body.detail ?? `Error ${res.status}`;
		else {
			add(body.geometry);
			fit(body.geometry);
		}
		fileInput.value = '';
	}

	async function save() {
		if (lieu && !lieuEdited) return linkLieu(lieu.ref); // as it is: the lieu-dit itself
		const polygons = (draw?.getSnapshot() ?? []).filter((f) => f.geometry.type === 'Polygon');
		if (!polygons.length) return (message = 'Draw at least one shape (click its corners, click the first one to close it)');
		const geometry: Geometry = { type: 'MultiPolygon', coordinates: polygons.map((f) => (f.geometry as Polygon).coordinates) };
		if (spec.wine !== undefined && !newName.trim()) return (message = 'Give the vineyard a name first');
		busy = true;
		const res = spec.wine !== undefined
			? await fetch('/api/vineyards', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ wine: spec.wine, name: newName, village, geometry })
				})
			: await fetch(`/api/${spec.kind}/${spec.id}/outline`, {
					method: 'PUT',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ geometry })
				});
		busy = false;
		const body = await res.json().catch(() => ({}));
		if (!res.ok) message = typeof body.detail === 'string' ? body.detail : `Error ${res.status}`;
		else close(true, spec.wine !== undefined ? body.id : undefined);
	}

	// Or a lieu-dit of the cadastre (the map store), found by name: its outline put on the map to keep as it is (saved,
	// the vineyard is that lieu-dit: the new one of a wine, or this vineyard's outline) or reshape first (saved as your
	// own outline, named after it)
	type Lieu = { id: number; name: string; ref: string; village: string | null; aocs: string[]; vines: number | null; mine: number | null };
	const lieuHint = (l: Lieu) =>
		[l.village, l.aocs[0] ?? null, l.mine ? 'your vineyard' : null].filter(Boolean).join(' · ');
	let lieu = $state<{ ref: string; name: string } | null>(null);
	let lieuShape = ''; // the drawing as the lieu-dit was loaded
	let lieuEdited = $state(false);
	const drawing = () =>
		JSON.stringify((draw?.getSnapshot() ?? []).filter((f) => f.geometry.type === 'Polygon').map((f) => (f.geometry as Polygon).coordinates));

	async function useLieu(l: Lieu) {
		if (!draw) return;
		if (shapes && !lieu && !(await ask(`Replace what's drawn here with the lieu-dit ${l.name}?`, { confirmLabel: 'Replace', danger: true }))) return;
		message = '';
		const res = await fetch(`/api/lookups/lieu-dit?ref=${encodeURIComponent(l.ref)}`);
		if (!res.ok) return (message = 'That lieu-dit’s outline couldn’t be loaded');
		const one: { name: string; village: string | null; geometry: Geometry } = await res.json();
		draw.clear();
		add(one.geometry);
		fit(one.geometry);
		if (spec.wine !== undefined) {
			newName = one.name;
			village = one.village ?? '';
		}
		lieu = { ref: l.ref, name: one.name };
		lieuShape = drawing();
		lieuEdited = false;
	}

	async function linkLieu(ref: string) {
		if (spec.wine === undefined && reply?.custom && !(await ask(`Use the lieu-dit as ${spec.name}'s outline? Your drawn one goes.`, { confirmLabel: 'Use the lieu-dit', danger: true }))) return;
		busy = true;
		message = '';
		const res = await fetch(spec.wine !== undefined ? `/api/wines/${spec.wine}/lieu-dit` : `/api/vineyards/${spec.id}/lieu-dit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ lieu_dit: ref })
		});
		busy = false;
		const body = await res.json().catch(() => ({}));
		if (!res.ok) message = typeof body.detail === 'string' ? body.detail : `Error ${res.status}`;
		else close(true, spec.wine !== undefined ? body.vineyard_id : undefined);
	}

	// Or one of your vineyards (an INAO climat, a lieu-dit made one before...), for a wine: it becomes its vineyard,
	// on its other vintages too, as a lieu-dit does; the search says what each is ("1er · INAO climat", "lieu-dit")
	type Mine = { id: number; name: string };
	const findMine = async (q: string) => (await lookup<Mine>('vineyards', { q })).filter((v) => v.id > 0);
	async function useMine(v: Mine) {
		if (spec.wine === undefined) return;
		busy = true;
		message = '';
		const res = await fetch(`/api/wines/${spec.wine}/vineyard`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ vineyard_id: v.id })
		});
		busy = false;
		const body = await res.json().catch(() => ({}));
		if (!res.ok) message = typeof body.detail === 'string' ? body.detail : `Error ${res.status}`;
		else close(true, body.vineyard_id);
	}

	async function remove() {
		if (!(await ask(`Remove your outline for ${spec.name}?${reply?.official ? ' The official one is drawn again.' : ''}`, { confirmLabel: 'Remove', danger: true }))) return;
		busy = true;
		const res = await fetch(`/api/${spec.kind}/${spec.id}/outline`, { method: 'DELETE' });
		busy = false;
		if (!res.ok) message = `Error ${res.status}`;
		else close(true);
	}
</script>

<div class="tools-card card" role="toolbar" aria-label="Outline of {spec.name || 'the new vineyard'}">
	<div class="head">
		<b>{spec.wine !== undefined ? (reply?.wine?.vineyard ? 'Change its vineyard' : 'New vineyard') : `Outline · ${spec.name}`}</b>
		<span class="muted small">{shapes ? `${shapes} shape${shapes > 1 ? 's' : ''}` : 'nothing drawn yet'}</span>
	</div>
	{#if spec.wine !== undefined}
		<div class="lieu">
			<Combobox id="mine-search" value={null} search={findMine} placeholder="Find one of your vineyards…"
				onchange={(_, item) => item && useMine(item)} />
			<span class="muted small">an INAO climat, a lieu-dit you have…: it becomes this wine's vineyard at once</span>
		</div>
	{/if}
	{#if spec.kind === 'vineyards'}
		<div class="lieu">
			<Combobox id="lieu-search" value={null} search={(q) => lookup<Lieu>('lieux-dits', { q })} hint={lieuHint}
				placeholder="Find a lieu-dit by name…" onchange={(_, item) => item && useLieu(item)} />
			<span class="muted small">
				{#if lieu && lieuEdited}{lieu.name}, reshaped: saved as your own outline
				{:else if lieu}{lieu.name} on the map: save it as it is, or reshape it first
				{:else}{spec.wine !== undefined ? 'shown on the map to keep or reshape; or draw one below' : 'shown on the map to keep or reshape; or draw it below'}{/if}
			</span>
		</div>
	{/if}
	{#if spec.wine !== undefined}
		<div class="fields">
			<label>Name <input bind:value={newName} placeholder="e.g. Les Poyeux" /></label>
			<label>Village <input bind:value={village} placeholder="optional" /></label>
		</div>
		{#if reply?.wine?.vineyard}<p class="muted small hint">Its vineyard now: {reply.wine.vineyard}. The one you pick or draw replaces it, on its other vintages with it too.</p>{/if}
	{/if}
	<div class="tools">
		<div class="seg">
			<button class:on={mode === 'polygon'} onclick={() => setMode('polygon')}>Draw</button>
			<button class:on={mode === 'select'} onclick={() => setMode('select')}>Edit</button>
		</div>
		<button class="btn" onclick={deleteSelected} disabled={!shapes}>Delete shape</button>
		<button class="btn" onclick={clearAll} disabled={!shapes}>Clear</button>
		<button class="btn" onclick={() => fileInput.click()}>Import file…</button>
		<input bind:this={fileInput} type="file" accept=".geojson,.json,.kml" hidden onchange={importFile} />
		{#if reply?.official && !reply.custom}
			<button class="btn" onclick={() => reply?.official && add(reply.official)}>Start from the official outline</button>
		{/if}
		<div class="seg">
			<button class:on={basemap === 'satellite'} onclick={() => (basemap = 'satellite')}>Satellite</button>
			<button class:on={basemap === 'plain'} onclick={() => (basemap = 'plain')}>Plain</button>
		</div>
	</div>
	<p class="muted small hint">
		{mode === 'polygon'
			? 'Click each corner; click the first point (or press Enter) to close the shape. Several shapes make one outline.'
			: 'Click a shape to select it, drag its points to adjust, drag a middle point to add one, right-click a point to delete it.'}
	</p>
	{#if message}<p class="message">{message}</p>{/if}
	<div class="foot">
		{#if reply?.custom}<button class="btn danger" disabled={busy} onclick={remove}>Remove my outline</button>{/if}
		<span class="spacer"></span>
		<button class="btn" disabled={busy} onclick={() => close(false)}>Cancel</button>
		<button class="btn primary" disabled={busy || !shapes} onclick={save}>{busy ? 'Saving…' : lieu && !lieuEdited ? `Use ${lieu.name}` : spec.wine !== undefined ? 'Create vineyard' : 'Save outline'}</button>
	</div>
</div>

<style>
	/* Over the full-size map: right of the page's column (desktop), across the top (phone) */
	.tools-card {
		position: absolute;
		top: 14px;
		left: 574px;
		right: 60px;
		max-width: 760px;
		z-index: 3;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px 14px;
		box-shadow: var(--shadow);
	}
	@media (max-width: 760px) {
		.tools-card {
			top: 10px;
			left: 10px;
			right: 54px;
			padding: 10px;
		}
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 12px;
	}
	/* the drawing tools in a row (they had taken the lieu-dit's column: one under the other, the card's width) */
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	/* a lieu-dit found by name, above the drawing tools */
	.lieu {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-bottom: 8px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border);
	}
	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.fields label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
	}
	.fields input {
		padding: 5px 8px;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: var(--surface);
		color: inherit;
		font: inherit;
		min-width: 160px;
	}
	.seg button {
		padding: 6px 12px;
	}
	.hint {
		margin: 0;
	}
	.small {
		font-size: 12px;
	}
	.message,
	.danger {
		color: var(--down);
	}
	.message {
		margin: 0;
		font-size: 13px;
	}
	.foot {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.spacer {
		flex: 1;
	}
</style>
