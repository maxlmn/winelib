<script lang="ts">
	/** The cellar as a contact sheet: a frame per wine with its uploaded label, by colour then region, as a wine list's
	 * order; a click opens the wine, its name showing under the pointer. The wines without a label are named in a list at
	 * the end, to add theirs. The frames are one shape, edge to edge: each label is fitted whole in its own, its edges
	 * carried on to fill it (labelFill), its bottles in a corner as in the rack (up to three, then one with their number). Only those near the window are loaded and drawn */
	import BottleEnd from '#lib/components/BottleEnd.svelte';
	import ColorMark from '#lib/components/ColorMark.svelte';
	import { labelFill } from '#lib/labelFill.ts';
	import { photoSrc } from '#lib/api/photos.ts';
	import { plural } from '#lib/format.ts';
	import { links } from '#lib/links.ts';
	import type { Bottle, RegionColors } from '#lib/types.ts';
	import { byListOrder, colorSection } from '#lib/wineList.ts';

	let { bottles, regionColors }: { bottles: Bottle[]; regionColors: RegionColors } = $props();

	// One frame a wine: its lines (other places, other sizes) together
	type Frame = { wine: Bottle; qty: number; sizes: { format: string | null; qty: number }[] };
	const frames = $derived.by(() => {
		const byWine = new Map<number, Frame>();
		for (const b of [...bottles].sort(byListOrder)) {
			const f = byWine.get(b.wine_id);
			if (!f) {
				byWine.set(b.wine_id, { wine: b, qty: b.qty, sizes: [{ format: b.format, qty: b.qty }] });
				continue;
			}
			f.qty += b.qty;
			const size = f.sizes.find((s) => s.format === b.format);
			if (size) size.qty += b.qty;
			else f.sizes.push({ format: b.format, qty: b.qty });
		}
		return [...byWine.values()];
	});
	const sections = $derived.by(() => {
		const out = new Map<string, Frame[]>();
		for (const f of frames) {
			if (!f.wine.label) continue;
			const { title } = colorSection(f.wine.color);
			const list = out.get(title);
			if (list) list.push(f);
			else out.set(title, [f]);
		}
		return [...out];
	});
	const without = $derived(frames.filter((f) => !f.wine.label));

	const MOST = 3; // bottle ends on a label: past that, one with their number
	const RATIO = 5 / 4; // most labels are a little wider than tall
	/** Once the label is loaded: its frame filled around it, its bottles (`marks`: ends and numbers, one under the other)
	 * in the corner where they hide the least. Their share of a frame is a phone's, the smallest */
	function fills(img: HTMLImageElement, marks: number) {
		const fill = () => {
			const found = labelFill(img, RATIO, { width: 24 / 163, height: (marks * 17 + 7) / 130 });
			if (!found) return;
			img.parentElement!.style.background = found.background;
			img.closest('a')!.dataset.corner = found.corner;
		};
		if (img.complete) fill();
		img.addEventListener('load', fill);
		return { destroy: () => img.removeEventListener('load', fill) };
	}

	const src = (url: string) => (/\.svg(\?|$)/i.test(url) ? url : photoSrc(url, 'thumb'));
</script>

{#each sections as [title, list] (title)}
	<section aria-label={title}>
		<h3><ColorMark color={list[0].wine.color} />{title} <span class="muted num">{list.length}</span></h3>
		<ul class="sheet">
			{#each list as { wine: w, qty, sizes } (w.wine_id)}
				<li>
					<a href={links.wine(w.wine_id)}>
						<span class="frame" style:aspect-ratio={RATIO}><img src={src(w.label!.url)} alt="" loading="lazy" decoding="async" use:fills={qty > MOST ? sizes.reduce((n, s) => n + (s.qty > 1 ? 2 : 1), 0) : qty} /></span>
						{#if w.label!.from_vintage}<span class="year num" title="The {w.label!.from_vintage}’s label">{w.vintage}</span>{/if}
						<span class="ends" aria-hidden="true">
							{#each sizes as s (s.format)}
								{#each { length: qty > MOST ? 1 : s.qty }}
									<span class="end"><BottleEnd region={regionColors[w.region]} color={w.color} format={s.format} size={14} /></span>
								{/each}
								{#if qty > MOST && s.qty > 1}<span class="count num">{s.qty}</span>{/if}
							{/each}
						</span>
						<span class="about">
							<b>{w.producer}</b>
							{#if w.cuvee}<span>{w.cuvee}</span>{/if}
							<span class="num">{w.vintage} · {plural(qty, 'bottle')}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/each}

{#if without.length}
	<section aria-label="Without a label">
		<h3>Without a label <span class="muted num">{without.length}</span></h3>
		<p class="muted hint">Open a wine to add its label: drop an image on its page, or use its ⋯ menu.</p>
		<ul class="names">
			{#each without as { wine: w } (w.wine_id)}
				<li>
					<ColorMark color={w.color} />
					<a href={links.wine(w.wine_id)}><b>{w.producer}</b>{w.cuvee ? ` – ${w.cuvee}` : ''} <span class="muted num">{w.vintage}</span></a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section + section {
		margin-top: 28px;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 0 12px;
		font-size: 14px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.sheet {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 2px;
	}
	/* off the window, a frame isn't drawn: a detailed drawing costs nothing until it's scrolled to */
	.sheet li {
		min-width: 0;
		content-visibility: auto;
		contain-intrinsic-size: auto 200px auto 160px;
		box-shadow: 0 0 0 1px var(--border); /* the hairline between two white labels */
	}
	.sheet a {
		position: relative;
		display: block;
	}
	.sheet a:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: -3px;
	}
	.frame {
		display: block;
		background: var(--surface-2);
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	/* the wine's own year, on a label borrowed from another vintage */
	.year {
		position: absolute;
		top: 4px;
		left: 4px;
		padding: 0 5px;
		border-radius: 3px;
		background: rgb(0 0 0 / 0.65);
		color: #fff;
		font-size: 11px;
	}
	/* its bottles, as in the cellar's rack, down the edge most labels leave empty, or in the corner labelFill found
	   emptier. A white ring keeps them apart from a dark label, its shadow from a white one */
	.ends {
		position: absolute;
		top: 5px;
		right: 5px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
	}
	a:global([data-corner$='left']) .ends {
		right: auto;
		left: 5px;
	}
	a:global([data-corner^='bottom']) .ends {
		top: auto;
		bottom: 5px;
	}
	/* a borrowed label's year, across from them */
	a:global([data-corner$='left']) .year {
		right: 4px;
		left: auto;
	}
	.end {
		display: flex;
		border-radius: 50%;
		box-shadow:
			0 0 0 1.5px #fff,
			0 0 2px 2px rgb(0 0 0 / 0.35);
	}
	.count {
		padding: 0 4px;
		border-radius: 7px;
		background: rgb(0 0 0 / 0.65);
		color: #fff;
		font-size: 11px;
		font-weight: 600;
		line-height: 15px;
	}
	/* which wine: under the pointer, or reached with the keyboard */
	.about {
		position: absolute;
		inset: auto 0 0;
		padding: 5px 8px 6px;
		background: rgb(0 0 0 / 0.75);
		color: #fff;
		font-size: 12px;
		line-height: 1.4;
		opacity: 0;
		pointer-events: none;
	}
	.about > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sheet a:focus-visible .about {
		opacity: 1;
	}
	@media (hover: hover) {
		.sheet a:hover .about {
			opacity: 1;
		}
	}
	.hint {
		margin: -6px 0 10px;
		font-size: 12px;
	}
	.names {
		columns: 300px;
		column-gap: 24px;
	}
	.names li {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding: 3px 0;
		font-size: 13px;
		break-inside: avoid;
	}
	@media (max-width: 760px) {
		.sheet {
			grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
			margin-inline: -15px; /* the card's whole width */
		}
	}
</style>
