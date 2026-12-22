import { loadDashboard } from '#lib/api/dashboard.ts';
import { JOURNAL, fetchLatest } from '#lib/api/tastings.ts';
import { regionColorsByName } from '#lib/regions.svelte.ts';
import type { CellarData, RegionColors } from '#lib/types.ts';

export const load = async ({ fetch, depends }) => {
	depends(JOURNAL);
	const [dashboard, latest, cellar] = await Promise.all([
		loadDashboard(fetch),
		fetchLatest(fetch),
		fetch('/api/cellar').then((r) => r.json() as Promise<CellarData>)
	]);
	return { dashboard, latest, cellar, regionColors: regionColorsByName as RegionColors };
};
