<script lang="ts">
	import type { RegionColors } from '#lib/types.ts';
	import { plural } from '#lib/format.ts';
	import OccasionCard from './OccasionCard.svelte';
	import ShowMore from './ShowMore.svelte';
	import { fmtMonth } from './journal.ts';
	import type { Occasion } from './journal.ts';

	/** onwine / shown: a wine pointed at, for a map to show it, and the one shown (OccasionCard's) */
	let {
		occasions,
		listKey,
		regionColors,
		onwine,
		shown = null,
		onplace
	}: {
		occasions: Occasion[];
		/** what the list shows (the filters): a change goes back to the first step */
		listKey: string;
		regionColors: RegionColors;
		onwine?: (w: Occasion['wines'][number]) => void;
		shown?: number | null;
		onplace?: (where: [number, number]) => void;
	} = $props();

	const STEP = 40;
	let limit = $state(STEP);
	// Back to the first step when the filters change, not when the older tastings come in under those shown
	$effect(() => {
		void listKey;
		limit = STEP;
	});

	// Month sections over the cards rendered so far, with the month's totals over all of them. Within a month,
	// grouped by month, then by day (newest first)
	const months = $derived.by(() => {
		const totals = new Map<string, { wines: number; occasions: number }>();
		for (const o of occasions) {
			const t = totals.get(o.date.slice(0, 7)) ?? { wines: 0, occasions: 0 };
			t.wines += o.wines.length;
			t.occasions += 1;
			totals.set(o.date.slice(0, 7), t);
		}
		const sections: { month: string; days: Occasion[][]; wines: number; occasions: number }[] = [];
		for (const o of occasions.slice(0, limit)) {
			const m = o.date.slice(0, 7);
			if (sections.at(-1)?.month !== m) sections.push({ month: m, days: [], ...totals.get(m)! });
			const days = sections.at(-1)!.days;
			if (days.at(-1)?.[0].date === o.date) days.at(-1)!.push(o);
			else days.push([o]);
		}
		return sections;
	});
</script>

{#each months as s (s.month)}
	<section>
		<h3>{fmtMonth(s.month)} <span class="muted num">{plural(s.wines, 'wine')} · {plural(s.occasions, 'occasion')}</span></h3>
		<div class="cards">
			{#each s.days.flat() as o (o.key)}
				<OccasionCard occasion={o} {regionColors} {onwine} {shown} {onplace} />
			{/each}
		</div>
	</section>
{/each}
<ShowMore shown={Math.min(limit, occasions.length)} total={occasions.length} step={STEP} onmore={() => (limit += STEP)} />

<style>
	section + section {
		margin-top: 22px;
	}
	h3 {
		font-size: 14px;
		margin: 0 0 10px;
		display: flex;
		align-items: baseline;
		gap: 10px;
	}
	h3 span {
		font-size: 12px;
		font-weight: 400;
	}
	/* A month's occasions one under the other, newest first: read down, each note beside its wine */
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}
</style>
