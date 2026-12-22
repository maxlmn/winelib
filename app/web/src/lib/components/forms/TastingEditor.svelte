<script lang="ts" module>
	import type { BottleOption, PlaceOption, WineSummary } from '#lib/api/forms.ts';

	/** What a new note starts from (?bottle_id, ?wine_id, ?place_id, ?date). */
	export interface TastingPrefill {
		bottle: BottleOption | null;
		wine: WineSummary | null;
		place: PlaceOption | null;
		date: string | null;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import BottleFields from './BottleFields.svelte';
	import Combobox from './Combobox.svelte';
	import Field from './Field.svelte';
	import PhotoField from './PhotoField.svelte';
	import { applyPhotoChange } from '#lib/api/photos.ts';
	import FormPage from './FormPage.svelte';
	import PlacePicker from './PlacePicker.svelte';
	import Section from './Section.svelte';
	import WineCard from './WineCard.svelte';
	import WinePicker from './WinePicker.svelte';
	import TagPicker from '#lib/components/TagPicker.svelte';
	import { suggestions } from '#lib/api/tags.ts';
	import {
		blank, bottleDraft, check, lookup, num, placeChoice, remove, save, scoped, toBottleDetails, toPlaceRef, toWineIn, today, wineErrors
	} from '#lib/api/forms.ts';
	import type { Choice, Options, PlaceChoice, TastingForm, WineDraft } from '#lib/api/forms.ts';
	import { links } from '#lib/links.ts';

	let { options, tasting, prefill }: { options: Options; tasting: TastingForm | null; prefill: TastingPrefill } = $props();

	// The form edits a copy; the route re-creates the editor for another note ({#key})
	const t = untrack(() => tasting);
	const pre = untrack(() => prefill);

	type BottleRow = BottleOption & { name: string };
	const asChoice = (b: BottleOption): Choice => ({ id: b.id, name: b.label, hint: `${b.qty} left` });

	// The cellar when drinking one of its bottles, the wine's own when started from a wine; else as last time (on
	// this device), "Other wine" the first time
	const SOURCE_KEY = 'winelib-tasting-source';
	const lastSource = (): 'cellar' | 'other' => {
		try {
			return localStorage.getItem(SOURCE_KEY) === 'cellar' ? 'cellar' : 'other';
		} catch {
			return 'other';
		}
	};
	let source = $state<'cellar' | 'other'>(pre.bottle ? 'cellar' : pre.wine ? 'other' : lastSource());
	$effect(() => {
		if (t) return;
		try {
			localStorage.setItem(SOURCE_KEY, source);
		} catch {
			/* not kept: private browsing */
		}
	});
	let bottle = $state<Choice | null>(pre.bottle ? asChoice(pre.bottle) : null);
	let consume = $state(true);
	let wine = $state<WineSummary | null>(pre.wine ?? pre.bottle?.wine ?? null);
	let draft = $state<WineDraft | null>(null);
	let details = $state(bottleDraft(t?.bottle, untrack(() => options.ad_hoc)));

	let date = $state(t ? blank(t.date) : (pre.date ?? today()));
	let place = $state<PlaceChoice | null>(placeChoice(t?.place ?? pre.place));
	// Your score (100-point): a slider, empty until you move it
	let rating = $state<number | null>(t?.rating ?? null);
	let glasses = $state<number | null>(t ? t.glasses : 1);
	// halves up to 6; a tasting saved with more keeps its count reachable
	const glassesMax = Math.max(6, Math.ceil((t?.glasses ?? 0) * 2) / 2);
	const halves = (n: number) => {
		const whole = Math.floor(n);
		return n - whole >= 0.5 ? (whole ? `${whole}½` : '½') : `${whole}`;
	};
	let sequence = $state<number | null>(t ? t.sequence : 1);
	let photo = $state({ file: null as File | null, remove: false });
	// New notes take the next slot in that evening's line-up, until the order is typed by hand
	let sequenceTouched = false;
	let evening = $state<{ next: number; count: number } | null>(null);
	$effect(() => {
		if (t) return;
		const placeId = place?.id;
		if (!date || !placeId) {
			evening = null;
			if (!sequenceTouched) sequence = 1;
			return;
		}
		const ctrl = new AbortController();
		fetch(`/api/lookups/next-sequence?date=${date}&place_id=${placeId}`, { signal: ctrl.signal })
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => {
				evening = d;
				if (d && !sequenceTouched) sequence = d.next;
			})
			.catch(() => {});
		return () => ctrl.abort();
	});
	const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
	const sequenceHint = $derived(
		evening?.count
			? `${ordinal(evening.next)} wine that evening · ${evening.count} already logged there`
			: 'Order in the day’s line-up'
	);
	let tags = $state(blank(t?.tags));
	// the wine's style as found that day ("fresh", "mineral"): not the occasion's tags above
	let styles = $state<string[]>(t?.styles ?? []);
	let styleWords = $state<string[]>([]);
	suggestions().then((s) => (styleWords = s));
	let notes = $state(blank(t?.notes));
	let errors = $state<Record<string, string>>({});
	// Purchase details are secondary when logging a tasting: folded, unless one of them has a problem
	let detailsOpen = $state(false);
	const bottleErrors = $derived(scoped(errors, 'bottle'));
	$effect(() => {
		if (Object.keys(bottleErrors).length) detailsOpen = true;
	});
	const MORE_KEY = 'winelib-tasting-more';
	const lastMore = () => {
		try {
			return localStorage.getItem(MORE_KEY) === 'open';
		} catch {
			return false;
		}
	};
	let moreOpen = $state(t ? true : lastMore());
	$effect(() => {
		if (errors.rating || errors.glasses || errors.sequence) moreOpen = true;
	});
	$effect(() => {
		if (t) return;
		try {
			localStorage.setItem(MORE_KEY, moreOpen ? 'open' : 'closed');
		} catch {
			/* not kept: private browsing */
		}
	});
	const moreSummary = $derived(
		[
			rating === null ? 'No score' : `${rating}/100`,
			glasses === null ? null : `${halves(glasses)} ${glasses > 1 ? 'glasses' : 'glass'}`,
			evening?.count && sequence ? `${ordinal(sequence)} wine that evening` : null,
			...styles,
			tags
		]
			.filter(Boolean)
			.join(' · ')
	);
	const detailsSummary = $derived(
		[details.bottle_size, details.price ? `${details.price} ${details.currency}` : null, details.provenance, details.vendor]
			.filter(Boolean)
			.join(' · ')
	);

	const searchBottles = async (q: string): Promise<BottleRow[]> =>
		(await lookup<BottleOption>('bottles', { q })).map((b) => ({ ...b, name: b.label }));

	// "Other wine" picked a wine you hold: its bottle from the cellar instead (picked when it's in one place)
	async function fromCellar() {
		if (!wine) return;
		const bottles = await lookup<BottleOption>('bottles', { wine_id: wine.id });
		source = 'cellar';
		bottle = bottles.length === 1 ? asChoice(bottles[0]) : null;
	}

	async function onsave() {
		check({
			...(!date ? { date: 'Pick the date' } : {}),
			...(!t && source === 'cellar' && !bottle ? { bottle_id: 'Pick the bottle from the cellar' } : {}),
			...(!t && source === 'other' && !wine && !draft ? { wine: 'Pick the wine, or create a new one' } : {}),
			...(!t && source === 'other' && draft ? wineErrors(draft, 'wine.') : {})
		});
		const note = { date, place: toPlaceRef(place), rating, glasses, sequence, tags, notes, styles };
		if (t) {
			// a cellar bottle's details are its line's (its other bottles'): edited from the bottle, not here
			await save('tastings', t.id, t.source === 'other' ? { ...note, bottle: { ...toBottleDetails(details), purchase_date: date || null } } : note);
			await applyPhotoChange(place?.name, date, photo);
			return links.tasting(t.id);
		}
		const body =
			source === 'cellar'
				? { ...note, source, bottle_id: bottle?.id, consume }
				: { ...note, source, wine: wine?.id ?? toWineIn(draft!), bottle: { ...toBottleDetails(details), purchase_date: date || null } };
		const { id } = await save('tastings', null, body);
		await applyPhotoChange(place?.name, date, photo);
		return links.tasting(id);
	}
</script>

{#snippet bottleRow(b: BottleRow)}
	<span class="name">{b.label}</span>
	<span class="muted small">{b.qty} left</span>
{/snippet}

<FormPage
	title={t ? 'Edit tasting note' : 'Add tasting note'}
	saveLabel="Save note"
	fallback={t ? links.tasting(t.id) : links.tastings()}
	{onsave}
	bind:fieldErrors={errors}
	remove={t
		? {
				what: 'this tasting note',
				message:
					t.source === 'other'
						? 'The note is deleted, and the bottle recorded just for it.'
						: t.took_bottle
							? 'The note is deleted. It took this bottle out of the cellar.'
							: t.took_bottle === false
								? 'The note is deleted. It didn’t take this bottle out of the cellar.'
								: 'The note is deleted. Whether it took this bottle out of the cellar isn’t known.',
				option: t.source === 'cellar' ? { label: 'Put the bottle back in the cellar (quantity + 1)', checked: !!t.took_bottle } : undefined,
				run: async (restore) => (await remove('tastings', t.id, restore ? 'restore=true' : ''), links.tastings())
			}
		: undefined}
>
	<Section title="Wine">
		{#snippet aside()}
			{#if !t}
				<div class="seg" role="radiogroup" aria-label="Source">
					<label class:on={source === 'cellar'}><input type="radio" name="source" value="cellar" bind:group={source} />From the cellar</label>
					<label class:on={source === 'other'}><input type="radio" name="source" value="other" bind:group={source} />Other wine</label>
				</div>
			{/if}
		{/snippet}

		{#if t}
			<WineCard wine={t.wine} extra={t.source === 'other' ? 'Not from the cellar' : 'Cellar bottle'} />
		{:else if source === 'cellar'}
			<div class="grid">
				<Field label="Bottle" for="t-bottle" required error={errors.bottle_id} span hint="Bottles in stock: producer, cuvée, appellation, vintage or bin">
					<Combobox
						id="t-bottle"
						value={bottle}
						search={searchBottles}
						row={bottleRow}
						required
						invalid={!!errors.bottle_id}
						placeholder="Search the cellar…"
						onchange={(c, item) => (bottle = item ? asChoice(item) : c)}
					/>
				</Field>
				<label class="check span">
					<input type="checkbox" bind:checked={consume} />
					Take the bottle out of the cellar (quantity − 1)
				</label>
			</div>
		{:else}
			<WinePicker bind:wine bind:draft {options} prefix="t" errors={{ ...scoped(errors, 'wine'), wine: errors.wine }} />
			{#if wine && wine.stock > 0}
				<p class="stock">
					{wine.stock} in your cellar: this note won’t take one out.
					<button type="button" class="link" onclick={fromCellar}>Take one from the cellar</button>
				</p>
			{/if}
		{/if}
	</Section>

	<Section title="Tasting">
		<div class="grid">
			<Field label="Date drank" for="t-date" required error={errors.date}>
				<input id="t-date" type="date" bind:value={date} aria-invalid={!!errors.date} />
			</Field>
			<div class="span place">
				<PlacePicker bind:value={place} placeTypes={options.place_types} id="t-place" error={errors.place ?? errors['place.name']} />
			</div>
			<Field label="Notes" for="t-notes" span>
				<textarea id="t-notes" rows="4" bind:value={notes} placeholder="Explosive nose of…"></textarea>
			</Field>
			<div class="span">
				<PhotoField place={place?.name} {date} bind:file={photo.file} bind:remove={photo.remove} />
			</div>
		</div>
	</Section>

	<!-- a note is the wine, the place and what you thought: the rest a tap away, open again next time if left open -->
	<Section title="Score, glasses and style" collapsible bind:open={moreOpen} summary={moreSummary}>
		<div class="grid">
			<Field label="Your score" for="t-rating" span hint="Leave it empty for no score">
				<div class="score">
					<input id="t-rating" type="range" min="70" max="100" step="1" value={rating ?? 70}
						class:unset={rating === null} oninput={(e) => (rating = +e.currentTarget.value)} />
					<span class="score-value num" class:none={rating === null}>{rating ?? 'No score'}</span>
					{#if rating !== null}<button type="button" class="link" onclick={() => (rating = null)}>Clear</button>{/if}
				</div>
			</Field>
			<Field label="Glasses" for="t-glasses" error={errors.glasses}>
				<div class="score">
					<input id="t-glasses" type="range" min="0" max={glassesMax} step="0.5" value={glasses ?? 0}
						class:unset={glasses === null} oninput={(e) => (glasses = +e.currentTarget.value)} />
					<span class="score-value num glasses-value" class:none={glasses === null}>{glasses === null ? 'Not said' : halves(glasses)}</span>
				</div>
			</Field>
			<Field label="Sequence" for="t-seq" hint={sequenceHint} error={errors.sequence}>
				<div class="stepper">
					<button type="button" aria-label="Earlier in the evening" disabled={(sequence ?? 0) <= 0}
						onclick={() => ((sequenceTouched = true), (sequence = Math.max(0, (sequence ?? 1) - 1)))}>−</button>
					<input
						id="t-seq"
						type="number"
						inputmode="numeric"
						min="0"
						step="1"
						value={sequence ?? ''}
						oninput={(e) => ((sequenceTouched = true), (sequence = num(e.currentTarget.value)))}
					/>
					<button type="button" aria-label="Later in the evening"
						onclick={() => ((sequenceTouched = true), (sequence = (sequence ?? 0) + 1))}>+</button>
				</div>
			</Field>
			<Field label="Style" for="t-styles" span hint="The wine as you found it: shown on its page, and filters the cellar">
				<TagPicker id="t-styles" bind:value={styles} suggestions={styleWords} />
			</Field>
			<Field label="Tags" for="t-tags" span hint="The occasion or this bottle, comma separated: Dinner, Gift, corked">
				<input id="t-tags" bind:value={tags} />
			</Field>
		</div>
	</Section>

	{#if t ? t.source === 'other' : source === 'other'}
		<Section title="Bottle details" collapsible bind:open={detailsOpen} summary={detailsSummary || 'Size, price, vendor, provenance'}>
			<!-- no purchase date: bought for the tasting, it's the tasting's -->
			<BottleFields bind:value={details} {options} prefix="t-b" errors={bottleErrors} dated={false} />
		</Section>
	{/if}
</FormPage>

<style>
	.seg {
		display: inline-flex;
		padding: 2px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--surface-2);
	}
	.seg label {
		padding: 4px 12px;
		border-radius: 6px;
		cursor: pointer;
		color: var(--muted);
		font-size: 13px;
	}
	.seg label.on {
		background: var(--surface);
		color: var(--text);
		font-weight: 600;
		box-shadow: var(--shadow);
	}
	.seg label:focus-within {
		outline: 2px solid var(--accent);
	}
	.seg input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		cursor: pointer;
	}
	.place {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.small {
		font-size: 12px;
		white-space: nowrap;
	}
	.score {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.score input[type='range'] {
		flex: 1;
		accent-color: var(--accent);
	}
	/* no score yet: a bare track, no knob or fill reading as a value; a click or a drag sets one */
	.score input.unset {
		opacity: 0.45;
		accent-color: var(--muted);
	}
	.score input.unset::-webkit-slider-thumb {
		opacity: 0;
	}
	.score input.unset::-moz-range-thumb {
		opacity: 0;
	}
	.score-value {
		min-width: 2.5em;
		font-size: 18px;
		font-weight: 700;
		color: var(--accent);
		text-align: right;
	}
	/* the order in the evening: typed, or a step either way */
	.stepper {
		display: flex;
		align-items: stretch;
		max-width: 11em;
	}
	.stepper input {
		flex: 1;
		min-width: 0;
		text-align: center;
		border-radius: 0;
		-moz-appearance: textfield;
		appearance: textfield;
	}
	.stepper input::-webkit-inner-spin-button,
	.stepper input::-webkit-outer-spin-button {
		-webkit-appearance: none;
		margin: 0;
	}
	.stepper button {
		width: 2.4em;
		flex: none;
		font-size: 17px;
		line-height: 1;
		color: var(--text);
		background: var(--surface-2, var(--bg));
		border: 1px solid var(--border);
		cursor: pointer;
	}
	.stepper button:first-child {
		border-radius: 8px 0 0 8px;
		border-right: 0;
	}
	.stepper button:last-child {
		border-radius: 0 8px 8px 0;
		border-left: 0;
	}
	.stepper button:hover:not(:disabled) {
		color: var(--accent);
	}
	.stepper button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.glasses-value {
		min-width: 2em;
	}
	.stock {
		margin: 10px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	.score-value.none {
		font-size: 13px;
		font-weight: 400;
		color: var(--muted);
		white-space: nowrap;
	}
</style>
