<script lang="ts">
	/** The cellar as a contact sheet: a frame per wine with its uploaded label, by colour then region, as a wine list's
	 * order; a click opens the wine. The wines without a label are named in a list at the end, to add theirs. Labels
	 * come in any shape: each is fitted whole in a square frame, so nothing moves as they load, and only those near the
	 * window are loaded and drawn */
	import ColorMark from '#lib/components/ColorMark.svelte';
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

	const src = (url: string) => (/\.svg(\?|$)/i.test(url) ? url : photoSrc(url, 'thumb'));
</script>

{#each sections as [title, list] (title)}
	<section aria-label={title}>
		<h3><ColorMark color={list[0].wine.color} />{title} <span class="muted num">{list.length}</span></h3>
		<ul class="sheet">
			{#each list as { wine: w, qty } (w.wine_id)}
				<li>
					<a href={links.wine(w.wine_id)}>
						<span class="frame"><img src={src(w.label!.url)} alt="" loading="lazy" decoding="async" /></span>
						<span class="name">{w.producer}</span>
						{#if w.cuvee}<span class="line">{w.cuvee}</span>{/if}
						<span class="line muted num">{w.vintage} · {plural(qty, 'bottle')}</span>
						{#if w.label!.from_vintage}<span class="line muted">The {w.label!.from_vintage}’s label</span>{/if}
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
		grid-template-columns: repeat(auto-fill, minmax(212px, 1fr));
		gap: 14px 10px;
	}
	/* off the window, a frame isn't drawn: a detailed drawing costs nothing until it's scrolled to */
	.sheet li {
		min-width: 0;
		content-visibility: auto;
		contain-intrinsic-size: auto 212px auto 280px;
	}
	.sheet a {
		display: block;
		color: var(--text);
		text-decoration: none;
	}
	.frame {
		display: block;
		aspect-ratio: 1;
		margin-bottom: 5px;
		padding: 3px;
		border: 1px solid var(--border);
		border-radius: 4px;
		background: var(--surface-2);
	}
	.sheet a:hover .frame {
		border-color: var(--accent);
	}
	/* the outline inside: what a frame draws past its edge is cut (content-visibility) */
	.sheet a:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.name,
	.line {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 12px;
		line-height: 1.45;
	}
	.name {
		font-weight: 600;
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
			gap: 12px 6px;
			margin-inline: -10px; /* nearly the card's whole width */
		}
		.frame {
			padding: 2px;
		}
	}
</style>
