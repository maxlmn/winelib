<script lang="ts" module>
	export type { Basemap } from '#lib/basemap.ts';
	export type Selection = { kind: 'appellation' | 'vineyard'; id: number } | null;
	/** What a lieu-dit's card offers (a wine page: "Make it this wine's vineyard"): its label, and what it does with
	 * the lieu-dit's store id ("lieu_dit:49060:les-poyeux") */
	export type LieuAction = { label: string; run: (id: string) => Promise<unknown> };
	/** How a kind of shape is drawn (LayerToggle cycles them): filled, its outline only, or not at all */
	export type LayerMode = 'fill' | 'outline' | 'off';
	export interface Layers {
		appellation: LayerMode;
		vineyard: LayerMode;
		/** the cadastre's lieux-dits, from close zoom */
		lieu: LayerMode;
	}
	export const DEFAULT_LAYERS: Layers = { appellation: 'fill', vineyard: 'fill', lieu: 'outline' };
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from 'maplibre-gl';
	import type { MapCollection, MapProps, RegionProps } from '#lib/types.ts';
	import type { FeatureCollection, Geometry } from 'geojson';
	import { plural, money } from '#lib/format.ts';
	import { links } from '#lib/links.ts';
	import { bbox } from '#lib/geo.ts';
	import { FALLBACK_REGION } from '#lib/colors.ts';
	import type { Extent } from '#lib/geo.ts';
	import { createMap, setBasemap } from '#lib/basemap.ts';
	import { cruShade, darken, lieuCru, lieuShare, shortName, type LieuCru, type LieuIn } from '#lib/cru.ts';
	import CruPin from '#lib/components/CruPin.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { accentColor, theme } from '#lib/theme.svelte.ts';
	import { contourRev, contours } from '#lib/contours.svelte.ts';
	import { addContourLayers, contoursOf, paintContours, setContourData } from '#lib/mapContours.ts';
	import { quietly } from '#lib/api/http.ts';
	import type { Basemap } from '#lib/basemap.ts';

	interface Props {
		appellations: MapCollection | null;
		vineyards: MapCollection | null;
		/** how each kind is drawn (filled, outlined, hidden) */
		layers?: Layers;
		/** the page's own shape: its card has no link to its page */
		here?: Selection;
		selected: Selection;
		basemap: Basemap;
		/** fit the view whenever this changes (e.g. a new region)... */
		fitKey: string;
		/** ...to this extent, or to the drawn data when not given */
		extent?: Extent | null;
		onselect: (p: MapProps | null) => void;
		/** keep the selected feature's card open, with a link to its page */
		pinCard?: boolean;
		/** region outlines, under everything else */
		regions?: FeatureCollection<Geometry | null, RegionProps> | null;
		/** clicking a region outline (the overview); without it, outlines are context only */
		onregion?: ((r: RegionProps) => void) | null;
		/** clicking a region opens its card with a link to this page (the home map), instead of onregion */
		regionHref?: ((r: RegionProps) => string) | null;
		/** a region's card's hint at what a click does (onregion) */
		regionHint?: string;
		/** what a lieu-dit's card offers when clicked */
		lieuAction?: LieuAction | null;
		/** where the hover card sits: the right when something covers the map's left (a full map's page column) */
		cardSide?: 'left' | 'right';
		/** pixels on the left covered by something (a full map's page column): framed in the rest */
		padLeft?: number;
		/** pixels at the bottom covered by something (a phone's page sheet over a full map) */
		padBottom?: number;
		/** the map once ready (a drawing toolbar works on it) */
		onmap?: (m: MlMap) => void;
		/** no cards nor clicks of its own (while an outline is drawn on it) */
		quiet?: boolean;
		/** the world repeated side by side when zoomed out (off: a wide box shows one world) */
		worldCopies?: boolean;
		/** a new framing (fitKey changed) flown to over this many ms instead of jumping (the first one always jumps) */
		flyMs?: number;
		/** a place pinned on the map ([lng, lat]: a restaurant, a home), or none */
		pin?: [number, number] | null;
	}

	let {
		appellations, vineyards, layers = DEFAULT_LAYERS, here = null,
		selected, basemap, fitKey, extent = null, onselect, pinCard = true,
		regions = null, onregion = null, regionHref = null, regionHint = 'Click to explore', worldCopies = true, lieuAction = null, cardSide = 'left', padLeft = 0, padBottom = 0, flyMs = 0, pin = null,
		onmap, quiet = false
	}: Props = $props();

	/** Vineyards in their region's tones, as the appellations: a notch darker (a cru darker still), their outline
	 * darker again, so they read as the finer grain inside an appellation */
	function shadeVineyards(fc: MapCollection): MapCollection {
		return {
			...fc,
			features: fc.features.map((f) => {
				const color = f.properties.color ?? FALLBACK_REGION;
				const cru = f.properties.cru ?? 0;
				return { ...f, properties: { ...f.properties, fill: darken(color, cru + 1), edge: darken(color, cru + 2) } };
			})
		};
	}

	/** Crus take a shade of their region's color. An appellation spanning others ("Bourgogne" around its villages:
	 * its box holds the centres of 3 or more) is an umbrella: drawn first and as an outline, so the detail shows */
	function shadeAppellations(fc: MapCollection): MapCollection {
		const boxes = fc.features.map((f) => bbox([f.geometry]));
		const centres = boxes.map((b) => b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
		const umbrella = boxes.map(
			(b, i) => !!b && centres.filter((c, j) => j !== i && c && c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3]).length >= 3
		);
		const features = fc.features.map((f, i) => {
			const color = f.properties.cru ? cruShade(f.properties.color ?? FALLBACK_REGION, f.properties.cru) : f.properties.color;
			return { ...f, properties: { ...f.properties, color, umbrella: umbrella[i] } };
		});
		return { ...fc, features: [...features.filter((f) => f.properties.umbrella), ...features.filter((f) => !f.properties.umbrella)] };
	}
	const EMPTY: MapCollection = { type: 'FeatureCollection', features: [], missing: [] };

	let container: HTMLDivElement;
	let map = $state<MlMap>();
	let ready = $state(false);
	let hovered = $state<MapProps | null>(null);
	// The cadastre's lieux-dits in view (zoomed in, with the vineyards shown): read from the store as the map moves
	type LieuProps = LieuCru & { id: string; name: string; village: string | null; aocs: string | null; vines: number | null; vineyard_id?: number | null };
	let lieuBusy = $state(false);
	let lieuError = $state('');
	async function runLieu(l: LieuProps) {
		if (!lieuAction) return;
		lieuBusy = true;
		lieuError = '';
		try {
			await lieuAction.run(l.id);
			pinnedLieu = null;
		} catch (e) {
			lieuError = e instanceof Error ? e.message : 'Couldn’t do it';
		} finally {
			lieuBusy = false;
		}
	}
	let hoveredLieu = $state<LieuProps | null>(null);
	let pinnedLieu = $state<LieuProps | null>(null);
	const framing = () => ({ top: 40, right: 40, bottom: 40 + padBottom, left: 40 + padLeft });
	// A phone's card (padBottom: the page's cards over the map's bottom): just above those cards, wherever they are
	// scrolled to (they come up over the map, which stays)
	let scrollY = $state(0);
	let wrapHeight = $state(0);
	let cardHeight = $state(0);
	const lowBottom = $derived(padBottom + 36 + scrollY);
	const LIEUX_ZOOM = 12;
	// asks for the lieux-dits in view again (set once the map is ready)
	let reloadLieux: (() => void) | null = null;
	let hoveredRegion = $state<RegionProps | null>(null);
	// a region clicked (regionHref): its card stays, with its link
	let pinnedRegion = $state<RegionProps | null>(null);
	const regionsAnswer = $derived(!!(onregion || regionHref));
	let fitted = '';

	// The card shows the clicked or selected feature (a shape, a lieu-dit, a region: it stays, its links within reach
	// while the pointer crosses others on the way to it), else what's under the pointer
	const pinned = $derived.by(() => {
		if (!pinCard || !selected) return null;
		const fc = selected.kind === 'appellation' ? appellations : vineyards;
		return fc?.features.find((f) => f.properties.id === selected.id)?.properties ?? null;
	});
	const card = $derived(pinned ?? (pinnedRegion || pinnedLieu ? null : hovered));
	const isPinned = $derived(!!card && card === pinned);
	// A vineyard card's cadastre facts (its own lieu-dit's, else the lieux-dits it lies in), asked once per vineyard
	type VineLieux = { lieu_dit: (LieuCru & { aocs: string[]; vines: number | null }) | null; lieux: LieuIn[] };
	const vineLieux = new SvelteMap<number, VineLieux | null>();
	$effect(() => {
		const id = card?.kind === 'vineyard' && card.id > 0 ? card.id : null;
		if (id == null || untrack(() => vineLieux.has(id))) return;
		vineLieux.set(id, null);
		fetch(`/api/vineyards/${id}/lieux`)
			.then((r) => (r.ok ? r.json() : null))
			.then((j) => j && vineLieux.set(id, { lieu_dit: j.lieu_dit, lieux: j.lieux ?? [] }))
			.catch(() => {});
	});
	const cardLieux = $derived(card?.kind === 'vineyard' ? (vineLieux.get(card.id) ?? null) : null);
	const lieu = $derived(pinnedLieu ?? (pinnedRegion || pinned ? null : hoveredLieu));
	const regionCard = $derived(pinnedRegion ?? (pinnedLieu || pinned ? null : hoveredRegion));
	const lieuPinned = $derived(!!lieu && !!pinnedLieu && lieu.id === pinnedLieu.id);
	const regionPinned = $derived(!!pinnedRegion && regionCard === pinnedRegion);
	// a shape tapped with the cards scrolled up too high for its card: they slide down just enough to show it, under
	// the map's controls
	const tappedCard = $derived(regionPinned || lieuPinned || (!!pinned && !!card && card.kind === pinned.kind && card.id === pinned.id));
	$effect(() => {
		if (!padBottom || !tappedCard || !cardHeight || !wrapHeight) return;
		const top = wrapHeight - untrack(() => lowBottom) - cardHeight;
		if (top < 64) window.scrollBy({ top: top - 64, behavior: 'smooth' });
	});
	const detailsUrl = (p: MapProps) => (p.kind === 'appellation' ? links.appellation(p.id) : links.vineyard(p.id));

	/** Fly to one appellation or vineyard (to `fallback` while its shape isn't drawn yet). */
	export function focus(sel: NonNullable<Selection>, fallback?: Extent | null) {
		const fc = sel.kind === 'appellation' ? appellations : vineyards;
		const f = fc?.features.find((f) => f.properties.id === sel.id);
		const b = (f && bbox([f.geometry])) ?? fallback;
		if (b && map) map.fitBounds(b, { padding: 80, maxZoom: sel.kind === 'vineyard' ? 15 : 11, duration: 700 });
	}

	onMount(() => {
		let m: MlMap | undefined;
		// left before the map was ready (a quick click on): the map made afterwards is removed at once, not leaked
		let gone = false;
		(async () => {
			// Opened where it will be fitted, when that's already known (the home page's map)
			m = await createMap(container, basemap, extent ? { bounds: extent, fitBoundsOptions: { padding: framing() } } : undefined);
			if (gone) return m.remove();
			if (!worldCopies) m.setRenderWorldCopies(false);
			{
				const mm = m;
				mm.addSource('regions', { type: 'geojson', data: EMPTY, promoteId: 'id' });
				mm.addSource('apps', { type: 'geojson', data: EMPTY, promoteId: 'id' });
				mm.addSource('vines', { type: 'geojson', data: EMPTY, promoteId: 'id' });
				const hover: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false];
				const sel: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false];

				// Region outlines, in each region's color, under everything else. Their opacity depends
				// on whether they're the overview (clickable) or a region's context (see below)
				mm.addLayer({
					id: 'regions-fill', type: 'fill', source: 'regions',
					paint: { 'fill-color': ['coalesce', ['get', 'color'], FALLBACK_REGION], 'fill-opacity': 0 }
				});
				mm.addLayer({
					id: 'regions-line', type: 'line', source: 'regions',
					paint: { 'line-color': ['coalesce', ['get', 'color'], FALLBACK_REGION], 'line-width': 1.5 }
				});

				mm.addLayer({
					id: 'apps-fill', type: 'fill', source: 'apps',
					paint: {
						'fill-color': ['coalesce', ['get', 'color'], FALLBACK_REGION],
						// Kept light so vineyards drawn inside stay readable; hover and selection lift it.
						// Your bottles and tastings aren't marked on the shapes (busy with many small ones): see the tooltip
						'fill-opacity': ['case', sel, 0.4, hover, 0.3, ['boolean', ['get', 'umbrella'], false], 0, ['boolean', ['get', 'dim'], false], 0.06, 0.16]
					}
				});
				mm.addLayer({
					id: 'apps-line', type: 'line', source: 'apps',
					paint: {
						'line-color': ['case', sel, accentColor(), ['coalesce', ['get', 'color'], FALLBACK_REGION]],
						'line-width': ['case', sel, 3, 1.2],
						// a region page's appellations outside its top list: there, but quieter
						'line-opacity': ['case', sel, 1, hover, 1, ['boolean', ['get', 'dim'], false], 0.45, 1]
					}
				});
				// Lieux-dits: a fine dashed line, filled only under the pointer (under the vineyards, over the appellations)
				mm.addSource('lieux', { type: 'geojson', data: EMPTY, generateId: true });
				mm.addLayer({
					id: 'lieux-fill', type: 'fill', source: 'lieux', minzoom: LIEUX_ZOOM,
					paint: { 'fill-color': '#f2e6c9', 'fill-opacity': ['case', hover, 0.25, 0.01] }
				});
				mm.addLayer({
					id: 'lieux-line', type: 'line', source: 'lieux', minzoom: LIEUX_ZOOM,
					paint: { 'line-color': '#f2e6c9', 'line-opacity': 0.75, 'line-width': ['case', hover, 1.6, 0.7], 'line-dasharray': [3, 2] }
				});
				// the clicked lieu-dit: its outline solid (a dash can't follow a feature's state: a layer of its own)
				mm.addLayer({
					id: 'lieux-picked', type: 'line', source: 'lieux', minzoom: LIEUX_ZOOM, filter: ['==', ['get', 'id'], ''],
					paint: { 'line-color': '#f2e6c9', 'line-opacity': 1, 'line-width': 2.4 }
				});
				mm.addLayer({
					id: 'vines-fill', type: 'fill', source: 'vines',
					paint: {
						'fill-color': ['get', 'fill'],
						'fill-opacity': ['case', sel, 0.95, hover, 0.92, 0.8]
					}
				});
				mm.addLayer({
					id: 'vines-line', type: 'line', source: 'vines',
					paint: {
						'line-color': ['case', sel, accentColor(), ['get', 'edge']],
						'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['case', sel, 2, 0.3], 15, ['case', sel, 3.5, 1.2]]
					}
				});
				// Contour lines and height bands inside the vineyards (mapContours.ts): over their colours, under their
				// outlines
				addContourLayers(mm, 'vines-line');
				// The relief (basemap.ts) over the fills, under the contours and the outlines: a vineyard's colour follows
				// its hillside (the base map's roads and names, under the fills, are shaded with them)
				if (mm.getLayer('relief')) mm.moveLayer('relief', 'vines-band');

				let hoverRef: { source: string; id: number } | null = null;
				const setHover = (ref: typeof hoverRef) => {
					if (hoverRef) mm.setFeatureState(hoverRef, { hover: false });
					hoverRef = ref;
					if (ref) mm.setFeatureState(ref, { hover: true });
				};
				// Regions answer the pointer only on the overview, and only where no shape is drawn over them
				const topFeature = (point: { x: number; y: number }) =>
					mm.queryRenderedFeatures([point.x, point.y], {
						layers: regionsAnswer ? ['vines-fill', 'lieux-fill', 'apps-fill', 'regions-fill'] : ['vines-fill', 'lieux-fill', 'apps-fill']
					})[0];
				// Rendered features carry flattened properties: take the region's own
				const regionOf = (id: unknown) => regions?.features.find((r) => r.properties.id === id)?.properties ?? null;

				mm.on('mousemove', (e) => {
					if (quiet) return;
					const f = topFeature(e.point);
					setHover(f ? { source: f.source, id: f.id as number } : null);
					const isRegion = f?.source === 'regions';
					const isLieu = f?.source === 'lieux';
					hoveredLieu = isLieu ? (f.properties as LieuProps) : null;
					hovered = f && !isRegion && !isLieu ? (f.properties as MapProps) : null;
					hoveredRegion = isRegion ? regionOf(f.id) : null;
					mm.getCanvas().style.cursor = f ? 'pointer' : '';
				});
				mm.on('mouseout', () => {
					setHover(null);
					hovered = null;
					hoveredRegion = null;
					hoveredLieu = null;
				});
				mm.on('click', (e) => {
					if (quiet) return;
					const f = topFeature(e.point);
					pinnedLieu = f?.source === 'lieux' ? (f.properties as LieuProps) : null;
					pinnedRegion = f?.source === 'regions' && regionHref ? regionOf(f.id) : null;
					if (f?.source === 'lieux') return;
					if (f?.source === 'regions') {
						const r = regionOf(f.id);
						if (r && onregion && !regionHref) onregion(r);
					} else onselect(f ? (f.properties as MapProps) : null);
				});
				// The lieux-dits in view, asked again a moment after the map stops moving
				let lieuxTimer: ReturnType<typeof setTimeout>;
				let lieuxAsked = '';
				const loadLieux = () => {
					clearTimeout(lieuxTimer);
					lieuxTimer = setTimeout(async () => {
						const source = mm.getSource('lieux') as GeoJSONSource | undefined;
						if (!source || mm.getZoom() < LIEUX_ZOOM || (layers.lieu === 'off' && !quiet)) return;
						const b = mm.getBounds();
						const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((x) => x.toFixed(3)).join(',');
						if (bbox === lieuxAsked) return;
						lieuxAsked = bbox;
						const r = await fetch(`/api/map/lieux-dits?bbox=${bbox}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
						// {more: true}: the view holds too many to draw (kept as it was)
						if (r?.type === 'FeatureCollection' && bbox === lieuxAsked) source.setData(r);
						else if (!r && bbox === lieuxAsked) lieuxAsked = ''; // failed: asked again at the next move or redraw
					}, 250);
				};
				mm.on('moveend', loadLieux);
				const sized = new ResizeObserver(() => {
					mm.resize();
					boxSize = container.clientWidth * 10000 + container.clientHeight;
					const c = mm.getContainer();
					if (lastFit && c.clientWidth > lastFit.pad.left + lastFit.pad.right + 40 && c.clientHeight > lastFit.pad.top + lastFit.pad.bottom + 40)
						mm.fitBounds(lastFit.b, { padding: lastFit.pad, duration: 0 });
				});
				// moved by hand (a drag, a wheel, a pinch, the zoom buttons): its view is the user's, kept as the box changes
				mm.on('movestart', (e) => {
					if ((e as { originalEvent?: Event }).originalEvent) lastFit = null;
					else {
						// flown elsewhere by the page (a wine pointed at): the hover cards of where it was go
						setHover(null);
						hovered = null;
						hoveredRegion = null;
						hoveredLieu = null;
					}
				});
				mm.on('zoomstart', (e) => {
					if ((e as { originalEvent?: Event }).originalEvent) lastFit = null;
				});
				sized.observe(container);
				mm.once('remove', () => sized.disconnect());
				loadLieux();
				map = mm;
				// Their names, while an outline is drawn (quiet: no cards to tell them), over everything
				mm.addLayer({
					id: 'lieux-label', type: 'symbol', source: 'lieux', minzoom: 13,
					layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 11, 'text-max-width': 8, visibility: 'none' },
					paint: { 'text-color': '#ffffff', 'text-halo-color': '#1c1a1f', 'text-halo-width': 1.4 }
				});
				// a place pinned (pin): a dot in the accent, ringed white, over everything
				mm.addSource('pin', { type: 'geojson', data: EMPTY });
				mm.addLayer({
					id: 'pin', type: 'circle', source: 'pin',
					paint: { 'circle-radius': 7, 'circle-color': accentColor(), 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 }
				});
				reloadLieux = loadLieux;
				ready = true;
				onmap?.(mm);
			}
		})();
		return () => {
			gone = true;
			m?.remove();
		};
	});

	$effect(() => {
		if (!ready || !map) return;
		(map.getSource('pin') as GeoJSONSource).setData(
			pin ? ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pin } }] } as FeatureCollection) : EMPTY
		);
	});

	// Region outlines: the overview's are filled and clickable; inside a region, an outline for context
	$effect(() => {
		if (!ready || !map) return;
		const drawable = (regions?.features ?? []).filter((f) => f.geometry);
		(map.getSource('regions') as GeoJSONSource).setData({ type: 'FeatureCollection', features: drawable } as FeatureCollection);
		const hover: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false];
		// filled while seen whole; fading as the map zooms in among their appellations and vineyards (the home map on a
		// vineyard: the region's colour mustn't cover it all)
		// A region's own depth (its `weight`, 0 to 1: how much of your wine it holds, the home map's) deepens its fill
		const depth: ExpressionSpecification = ['coalesce', ['get', 'weight'], 0.4];
		map.setPaintProperty(
			'regions-fill',
			'fill-opacity',
			regionsAnswer
				? ['interpolate', ['linear'], ['zoom'], 6, ['case', hover, 0.6, ['+', 0.05, ['*', 0.5, depth]]], 9, ['case', hover, 0.1, 0.03]]
				: 0.05
		);
		map.setPaintProperty('regions-line', 'line-width', regionsAnswer ? ['case', hover, 2.5, 1.5] : 2);
		map.setPaintProperty('regions-line', 'line-dasharray', regionsAnswer ? [1, 0] : [3, 2]);
	});

	// The shapes, coloured once per change of the data (not again when only the framing changes: a legend click)
	const shadedApps = $derived(appellations ? shadeAppellations(appellations) : EMPTY);
	const shadedVines = $derived(vineyards ? shadeVineyards(vineyards) : EMPTY);
	// the shown vineyards' contours: asked for per vineyard and kept (mapContours.ts), so a map whose vineyards arrive in
	// batches asks only for the new ones, its contours staying meanwhile; again when one's relief is just worked out
	let contourLines = $state<FeatureCollection | null>(null);
	const vineIds = $derived(contours.on && vineyards ? vineyards.features.filter((f) => f.geometry).map((f) => Number(f.id)) : []);
	$effect(() => {
		const ids = vineIds;
		void contourRev.rev;
		if (!ids.length) {
			contourLines = null;
			return;
		}
		const abort = new AbortController();
		contoursOf(ids, abort.signal)
			.then((fc) => (contourLines = fc))
			.catch(quietly);
		return () => abort.abort();
	});
	$effect(() => {
		if (!ready || !map) return;
		setContourData(map, contourLines);
	});
	$effect(() => {
		if (!ready || !map) return;
		(map.getSource('apps') as GeoJSONSource).setData(shadedApps);
	});
	$effect(() => {
		if (!ready || !map) return;
		(map.getSource('vines') as GeoJSONSource).setData(shadedVines);
	});
	// Framed when fitKey changes (a new page, a legend's shape), on the extent or else the shapes. Not while the map's box
	// is still too small for its margins (a page still laying itself out): the fit would fail and the world stay shown;
	// it's framed once the box has its size (boxSize, followed below)
	let boxSize = $state(0);
	// the last framing, made again when the box changes size (a page still laying itself out) until it's moved by hand
	let lastFit: { b: Extent; pad: ReturnType<typeof framing> } | null = null;
	$effect(() => {
		if (!ready || !map) return;
		if (fitKey !== fitted && (extent || appellations || vineyards)) {
			const b = extent ?? bbox([...(appellations?.features ?? []), ...(vineyards?.features ?? [])].map((f) => f.geometry));
			const pad = framing();
			const c = map.getContainer();
			if (b && boxSize >= 0 && c.clientWidth > pad.left + pad.right + 40 && c.clientHeight > pad.top + pad.bottom + 40) {
				const first = !fitted;
				fitted = fitKey;
				lastFit = { b, pad };
				map.fitBounds(b, { padding: pad, duration: first ? 0 : flyMs });
			}
		}
	});

	$effect(() => {
		if (!ready || !map) return;
		const on = (m: LayerMode) => (m === 'off' ? 'none' : 'visible');
		for (const id of ['apps-fill', 'apps-line']) map.setLayoutProperty(id, 'visibility', on(layers.appellation));
		for (const id of ['vines-fill', 'vines-line']) map.setLayoutProperty(id, 'visibility', on(layers.vineyard));
		// the lieux-dits always while drawing (their outlines and names to draw along)
		for (const id of ['lieux-fill', 'lieux-line', 'lieux-picked']) map.setLayoutProperty(id, 'visibility', layers.lieu !== 'off' || quiet ? 'visible' : 'none');
		map.setLayoutProperty('lieux-label', 'visibility', quiet ? 'visible' : 'none');
		if (layers.lieu !== 'off' || quiet) reloadLieux?.();
	});

	// Selection outline follows the theme's accent
	$effect(() => {
		if (!ready || !map) return;
		const sel: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false];
		map.setPaintProperty('apps-line', 'line-color', ['case', sel, accentColor(), ['coalesce', ['get', 'color'], FALLBACK_REGION]]);
		map.setPaintProperty('vines-line', 'line-color', ['case', sel, accentColor(), ['get', 'edge']]);
	});

	// The clicked lieu-dit's solid outline
	$effect(() => {
		if (!ready || !map?.getLayer('lieux-picked')) return;
		map.setFilter('lieux-picked', ['==', ['get', 'id'], pinnedLieu?.id ?? '']);
		// over the vineyards' fills (the lieux-dits' own lines are under them), under the names and the pin
		if (pinnedLieu && map.getLayer('lieux-label')) map.moveLayer('lieux-picked', 'lieux-label');
	});

	// Selection highlight
	let selRef: { source: string; id: number } | null = null;
	$effect(() => {
		if (!ready || !map) return;
		void appellations, vineyards; // re-apply after setData clears feature state
		if (selected) {
			pinnedLieu = null;
			pinnedRegion = null;
		}
		if (selRef) map.setFeatureState(selRef, { selected: false });
		selRef = selected ? { source: selected.kind === 'appellation' ? 'apps' : 'vines', id: selected.id } : null;
		if (selRef) map.setFeatureState(selRef, { selected: true });
	});

	$effect(() => {
		if (!quiet) return;
		hovered = null;
		hoveredRegion = null;
		hoveredLieu = null;
		pinnedLieu = null;
	});

	$effect(() => {
		if (!ready || !map) return;
		setBasemap(map, basemap, theme.dark);
		// on the photos, the fills light enough to see the vines under them (the outlines carry the shapes)
		const photo = basemap === 'satellite';
		const hover: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false];
		const sel: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false];
		// zoomed in to the lieux-dits (LIEUX_ZOOM on), the fills fade so their outlines read through: an appellation
		// almost to its outline, a vineyard to a tint
		// an outline only: no fill but a touch under the pointer or selected (what's there, what's picked)
		const vines = (k: number): ExpressionSpecification => layers.vineyard === 'outline'
			? ['case', sel, 0.18, hover, 0.12, 0]
			: ['case', sel, (photo ? 0.4 : 0.95) * k, hover, (photo ? 0.35 : 0.92) * k, (photo ? 0.22 : 0.8) * k];
		const apps = (k: number): ExpressionSpecification => layers.appellation === 'outline'
			? ['case', sel, 0.12, hover, 0.08, 0]
			: ['case', sel, (photo ? 0.18 : 0.4) * k, hover, (photo ? 0.14 : 0.3) * k, ['boolean', ['get', 'umbrella'], false], 0, ['boolean', ['get', 'dim'], false], (photo ? 0.02 : 0.06) * k, (photo ? 0.06 : 0.16) * k];
		map.setPaintProperty('vines-fill', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], LIEUX_ZOOM - 1, vines(1), LIEUX_ZOOM + 1, vines(0.55)]);
		map.setPaintProperty('apps-fill', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], LIEUX_ZOOM - 1, apps(1), LIEUX_ZOOM + 1, apps(0.25)]);
		paintContours(map, theme.dark, layers.vineyard, contours.on);
		// the lieux-dits' dashes: cream over a dark or photo basemap, a warm grey over the light Plain one
		const lieu = basemap === 'plain' && !theme.dark ? '#8f8389' : '#f2e6c9';
		if (map.getLayer('lieux-line')) {
			map.setPaintProperty('lieux-line', 'line-color', lieu);
			map.setPaintProperty('lieux-picked', 'line-color', lieu);
			map.setPaintProperty('lieux-fill', 'fill-color', lieu);
			map.setPaintProperty('lieux-fill', 'fill-opacity', layers.lieu === 'fill' ? ['case', hover, 0.4, 0.2] : ['case', hover, 0.25, 0.01]);
			const light = basemap === 'plain' && !theme.dark;
			map.setPaintProperty('lieux-label', 'text-color', light ? '#4a4448' : '#ffffff');
			map.setPaintProperty('lieux-label', 'text-halo-color', light ? '#f3f0eb' : '#1c1a1f');
		}
	});
</script>

<svelte:window bind:scrollY />

<div class="wrap" bind:clientHeight={wrapHeight}>
	<div class="canvas" bind:this={container}></div>
	{#if regionCard}
		<div class="hover card" class:right={cardSide === 'right'} class:low={padBottom > 0} style:bottom={padBottom > 0 ? `${lowBottom}px` : null} bind:clientHeight={cardHeight} class:pinned={regionPinned}>
			{#if regionPinned}<button class="close" onclick={() => (pinnedRegion = null)} aria-label="Close">✕</button>{/if}
			<div class="kind">region{regionCard.country && regionCard.country !== regionCard.name ? ` · ${regionCard.country}` : ''}</div>
			<b class="place-region">{regionCard.name}</b>
			<div class="muted num">
				{[regionCard.appellations && plural(regionCard.appellations, 'appellation'), regionCard.vineyards && plural(regionCard.vineyards, 'vineyard')].filter(Boolean).join(' · ')}
			</div>
			{#if regionCard.bottles}<div class="num owned">{regionCard.bottles} btl in cellar · {money(regionCard.value)}</div>{/if}
			{#if regionCard.tastings}<div class="num tasted">✎ {plural(regionCard.tastings, 'tasting')}</div>{/if}
			<!-- the card's link shown from the first hover: a click keeps the card (it follows the pointer till then) -->
			{#if regionHref}<a class="go" href={regionHref(regionCard)} tabindex={regionPinned ? 0 : -1}>Open region →</a>
			{:else}<div class="muted hint">{regionHint}</div>{/if}
		</div>
	{:else if lieu}
		<div class="hover card" class:right={cardSide === 'right'} class:low={padBottom > 0} style:bottom={padBottom > 0 ? `${lowBottom}px` : null} bind:clientHeight={cardHeight} class:pinned={lieuPinned}>
			{#if lieuPinned}<button class="close" onclick={() => (pinnedLieu = null)} aria-label="Close">✕</button>{/if}
			<div class="kind">lieu-dit · cadastre</div>
			<b class="place-lieu">{lieu.name}</b>
			{#if lieu.village}<div class="muted"><Icon name="village" size={12} /> {lieu.village}</div>{/if}
			<!-- the cru's badge on the cru's name: "80% in Beaurepaire 1er" -->
			{#if lieuCru(lieu)}<div class="cru">{lieuCru(lieu)}<CruPin cru={lieu.cru} /></div>{/if}
			{#if lieu.aocs}<div class="aocs">{lieu.aocs.split('; ').slice(0, 3).join(' · ')}{lieu.aocs.split('; ').length > 3 ? ' …' : ''}</div>{/if}
			{#if lieu.vines}<div class="muted num vines">{Math.round(lieu.vines * 100)}% in AOC vines</div>{/if}
			{#if lieu.vineyard_id}<a class="go" href={links.vineyard(lieu.vineyard_id)} tabindex={lieuPinned ? 0 : -1}>Its page →</a>{/if}
			{#if lieuAction}
				<button class="lieu-action" disabled={lieuBusy} tabindex={lieuPinned ? 0 : -1} onclick={() => runLieu(lieu!)}>{lieuBusy ? 'Saving…' : lieuAction.label}</button>
				{#if lieuPinned && lieuError}<div class="lieu-error">{lieuError}</div>{/if}
			{/if}
		</div>
	{:else if card}
		<div class="hover card" class:right={cardSide === 'right'} class:low={padBottom > 0} style:bottom={padBottom > 0 ? `${lowBottom}px` : null} bind:clientHeight={cardHeight} class:pinned={isPinned}>
			{#if isPinned}<button class="close" onclick={() => onselect(null)} aria-label="Close">✕</button>{/if}
			<div class="kind">{#if card.kind === 'vineyard'}<Icon name="vineyard" size={11} /> {/if}{card.kind}</div>
			<b title={card.name} class="place-{card.kind}">{card.kind === 'vineyard' && card.cru ? shortName(card.name) : card.name}</b><CruPin cru={card.cru} name={card.kind === 'vineyard' ? undefined : card.name} />
			{#if card.village || card.subregion}
				<div class="muted">{card.subregion ?? ''}{#if card.subregion && card.village} · {/if}{#if card.village}<Icon name="village" size={12} /> {card.village}{/if}</div>
			{/if}
			{#if cardLieux}
				{@const facts = cardLieux.lieu_dit ?? cardLieux.lieux[0] ?? null}
				{#if cardLieux.lieu_dit && lieuCru(cardLieux.lieu_dit)}<div class="cru">{lieuCru(cardLieux.lieu_dit)}<CruPin cru={cardLieux.lieu_dit.cru} /></div>{/if}
				{#if !cardLieux.lieu_dit && cardLieux.lieux.length}<div class="aocs"><span class="muted">Lieu-dit</span> {cardLieux.lieux.map(lieuShare).join(' · ')}</div>{/if}
				{#if facts?.aocs.length}<div class="aocs">{facts.aocs.slice(0, 3).join(' · ')}{facts.aocs.length > 3 ? ' …' : ''}</div>{/if}
				{#if facts?.vines}<div class="muted num vines">{Math.round(facts.vines * 100)}% in AOC vines</div>{/if}
			{/if}
			{#if card.bottles}<div class="num owned">{card.bottles} btl in cellar · {money(card.value)}</div>{/if}
			{#if card.tastings}
				<div class="num tasted">✎ {plural(card.tastings, 'tasting')}</div>
			{/if}
			<!-- its page's link (none for the page's own shape), shown from the first hover: a click keeps the card -->
			{#if pinCard && !(here && here.kind === card.kind && here.id === card.id)}
				<a class="go" href={detailsUrl(card)} tabindex={isPinned ? 0 : -1}>Details →</a>
			{/if}
		</div>
	{/if}
</div>

<style>
	.wrap {
		position: absolute;
		inset: 0;
	}
	.canvas {
		position: absolute;
		inset: 0;
	}
	.hover {
		position: absolute;
		left: 12px;
		top: 12px;
		padding: 9px 12px;
		pointer-events: none;
		font-size: 13px;
		max-width: 300px;
	}
	.hover.right {
		left: auto;
		right: 56px;
	}
	/* the map's bottom covered (a phone's page sheet), its top the controls: the card just above what covers it */
	.hover.low {
		top: auto;
		left: 12px;
		right: 12px;
		max-width: none;
	}
	/* ...and short, the map being small there: the name, what you have of it and its link, on a line or two (the
	   rest is on its page) */
	.hover.low {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 10px;
		padding: 7px 12px;
	}
	.hover.low :is(.kind, .aocs, .vines, .hint) {
		display: none;
	}
	.hover.low :is(.go, .cru, .aocs) {
		margin-top: 0;
	}
	.hover.pinned {
		pointer-events: auto;
		padding-right: 30px;
	}
	.close {
		position: absolute;
		top: 6px;
		right: 6px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
		font-size: 12px;
	}
	.tasted {
		color: var(--accent);
		font-weight: 600;
	}
	.lieu-action {
		margin-top: 8px;
		padding: 5px 10px;
		border: none;
		border-radius: 7px;
		background: var(--accent);
		color: var(--on-accent);
		font: inherit;
		font-size: 12px;
		cursor: pointer;
	}
	.lieu-error {
		color: var(--down);
		font-size: 12px;
		margin-top: 4px;
	}
	.aocs {
		font-size: 12px;
		margin-top: 2px;
	}
	.cru {
		font-size: 12px;
		font-weight: 600;
		margin-top: 2px;
	}
	.go {
		display: inline-block;
		margin-top: 4px;
		font-weight: 600;
	}
	.hint {
		font-size: 11px;
		margin-top: 2px;
	}
	.kind {
		font-size: 10px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}
	.owned {
		color: var(--gold-text);
		font-weight: 600;
	}
</style>
