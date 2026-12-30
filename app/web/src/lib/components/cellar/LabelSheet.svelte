<script lang="ts">
	/** The cellar as a contact sheet: a frame per wine with its uploaded label, by colour then region, as a wine list's
	 * order; a click opens the wine, its name showing under the pointer. The wines without a label are named in a list at
	 * the end, to add theirs. The frames are one shape, edge to edge: each label is fitted whole in its own, its edges
	 * carried on to fill it (labelFill). Only those near the window are loaded and drawn */
	import ColorMark from '#lib/components/ColorMark.svelte';
	import { labelFill } from '#lib/labelFill.ts';
	import { photoSrc } from '#lib/api/photos.ts';
	import { plural } from '#lib/format.ts';
	import { links } from '#lib/links.ts';
	import type { Bottle } from '#lib/types.ts';
	import { byListOrder, colorSection } from '#lib/wineList.ts';

	let { bottles }: { bottles: Bottle[] } = $props();

	// One frame a wine: its lines (other places, other sizes) together
	type Frame = { wine: Bottle; qty: number };
	const frames = $derived.by(() => {
		const byWine = new Map<number, Frame>();
		for (const b of [...bottles].sort(byListOrder)) {
			const f = byWine.get(b.wine_id);
			if (f) f.qty += b.qty;
			else byWine.set(b.wine_id, { wine: b, qty: b.qty });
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

	const RATIO = 5 / 4; // most labels are a little wider than tall
	/** Once the label is loaded: its frame filled around it */
	function fills(img: HTMLImageElement) {
		const fill = () => {
			const background = labelFill(img, RATIO);
			if (background) img.parentElement!.style.background = background;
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
			{#each list as { wine: w, qty } (w.wine_id)}
				<li>
					<a href={links.wine(w.wine_id)}>
						<span class="frame" style:aspect-ratio={RATIO}><img src={src(w.label!.url)} alt="" loading="lazy" decoding="async" use:fills /></span>
						{#if w.label!.from_vintage}<span class="year num" title="The {w.label!.from_vintage}’s label">{w.vintage}</span>{/if}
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
		right: 4px;
		padding: 0 5px;
		border-radius: 3px;
		background: rgb(0 0 0 / 0.65);
		color: #fff;
		font-size: 11px;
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
