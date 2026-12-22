<script lang="ts">
	import { regionLabel } from '#lib/regions.svelte.ts';
	import type { Snippet } from 'svelte';
	import { FALLBACK_REGION } from '#lib/colors.ts';
	import Icon from '#lib/components/Icon.svelte';
	import CruPin from '#lib/components/CruPin.svelte';
	import type { IconName } from '#lib/components/Icon.svelte';

	interface Props {
		/** what this page is about: "Producer", "Wine", "Appellation · AOC"... */
		kind: string;
		/** before `kind`: person for a producer, globe for a region... */
		icon?: IconName;
		title: Snippet | string;
		/** region > sub-region > village, the region with its color's dot; an item may be a link ({ label, href }) and say
		 *  what kind of place it is (`place`: its type, app.css's .place-*) and its cru (`cru`: its badge) */
		trail?: (string | Part | null | undefined)[];
		regionColor?: string | null;
		/** makes the trail's first item (the region) a link to its page */
		regionHref?: string | null;
		actions?: Snippet;
		/** right column next to the facts, e.g. a map or the stats */
		aside?: Snippet;
		children?: Snippet;
		/** under the columns, the card's whole width (a grape's description) */
		below?: Snippet;
		/** a band at the card's foot, part of it (a bottle's page: that bottle under its wine) */
		footer?: Snippet;
		/** just under the trail, in the title's column (a wine's style tags) */
		under?: Snippet;
	}

	type Part = { label: string; href?: string | null; title?: string; place?: 'region' | 'appellation' | 'village' | 'lieu' | 'vineyard'; cru?: number | null };
	let { kind, icon, title, trail = [], regionColor, regionHref = null, actions, aside, children, below, footer, under }: Props = $props();

	// The first item is the region when the page has one (regionColor / regionHref): named with its country
	const parts = $derived(
		trail
			.map((x): Part | null | undefined => (typeof x === 'string' ? { label: x } : x))
			.filter((x): x is Part => !!x && !!x.label?.trim())
			.map((p, i) => (i === 0 && (regionColor !== undefined || regionHref) ? { ...p, label: regionLabel(p.label), place: 'region' as const } : p))
	);
</script>

<header class="card head" style:--region={regionColor ?? FALLBACK_REGION}>
	<div class="top">
		<div class="titles">
			<div class="kind">{#if icon}<Icon name={icon} size={12} />{/if}{kind}</div>
			<h1>{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}</h1>
			{#if parts.length}
				<div class="trail">
					{#each parts as p, i}
						{#if i}<span class="sep">›</span>{/if}<span class="part">{#if p.place === 'village' || p.place === 'vineyard'}<span class="place-icon"><Icon name={p.place} size={13} /></span>{/if}{#if i === 0 && regionHref}<a class="region-link place-region" class:region={!!regionColor} href={regionHref}>{p.label}</a>{:else if p.href}<a class="trail-link {p.place ? `place-${p.place}` : ''}" href={p.href} title={p.title}>{p.label}</a>{:else}<span class:region={i === 0 && regionColor} class={p.place ? `place-${p.place}` : ''} title={p.title}>{p.label}</span>{/if}<CruPin cru={p.cru} name={p.label} /></span>
					{/each}
				</div>
			{/if}
			{#if under}{@render under()}{/if}
		</div>
		{#if actions}<div class="page-actions">{@render actions()}</div>{/if}
	</div>
	{#if children || aside}
		<div class="body" class:split={aside && children}>
			{#if children}<div class="main">{@render children()}</div>{/if}
			{#if aside}<div class="aside">{@render aside()}</div>{/if}
		</div>
	{/if}
	{#if below}{@render below()}{/if}
	{#if footer}<div class="foot">{@render footer()}</div>{/if}
</header>

<style>
	.head {
		border-top: 4px solid var(--region);
		padding: 18px 20px;
		margin-bottom: 14px;
	}
	/* the footer: to the card's edges, tinted, its bottom corners the card's */
	.foot {
		margin: 16px -20px -18px;
		padding: 12px 20px 14px;
		background: var(--surface-2);
		border-top: 1px solid var(--border);
		border-radius: 0 0 var(--radius) var(--radius);
	}
	/* the buttons at the top right, whatever the title's length (it wraps in its column) */
	.top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px 20px;
	}
	.titles {
		flex: 1;
		min-width: 0;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
		margin-bottom: 2px;
	}
	h1 {
		font-size: 24px;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.trail {
		margin-top: 4px;
		color: var(--muted);
		display: flex;
		flex-wrap: wrap;
		gap: 0 6px;
	}
	/* the region in the text's colour, its own as a dot before it: many are too pale to read (Champagne's yellow) */
	.region {
		color: var(--text);
		font-weight: 600;
	}
	.region::before {
		content: '';
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--region);
		box-shadow: inset 0 0 0 1px #0000001a;
	}
	.sep {
		opacity: 0.6;
	}
	.part {
		display: inline-flex;
		align-items: center;
		min-width: 0;
	}
	.place-icon {
		display: inline-flex;
		margin-right: 4px;
		opacity: 0.75;
	}
	.body {
		margin-top: 16px;
		display: grid;
		gap: 20px;
	}
	.body.split {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}
	.main,
	.aside {
		min-width: 0;
	}
	/* nothing in it (a wine on no list, its map out full size): no gap under the title, no empty column */
	.main:empty,
	.aside:empty,
	.body:not(:has(> :not(:empty))) {
		display: none;
	}
	.body.split:has(> :empty) {
		grid-template-columns: minmax(0, 1fr);
	}
	@media (max-width: 900px) {
		.body.split {
			grid-template-columns: 1fr;
		}
	}
	.region-link:hover,
	.trail-link:hover {
		text-decoration: underline;
	}
	.trail-link {
		color: inherit;
		text-decoration: none;
	}
</style>
