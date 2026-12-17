/**
 * "A year in wine" (or in restaurants): a year's tastings, or its restaurant meals, as dots, drawn on a canvas so it
 * can be saved as a picture or a video. First they appear in the order they happened, stacked in their month's
 * column (the year's rhythm); then they fly into one mosaic, group by group (a wine's region, a meal's country), with
 * a legend: each group's share of the year. A wine is a bottle seen end-on, as everywhere in WineLib (its region's
 * colour, the wine's colour as the cork); a meal is a plate in its country's colour, its Michelin stars on it.
 * 1080 x 1350 (a 4:5 post).
 */
import { FALLBACK_REGION, typeColor } from './colors.ts';
import { regionColor, regionLabel } from './regions.svelte.ts';

export const W = 1080;
export const H = 1350;
const PAD = 72;
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const SANS = '"Inter", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const BRAND = '"Sora", system-ui, sans-serif';
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const LEGEND_ROWS = 6; // per column, two columns; the rest summed up
const UNKNOWN = '\u0000unknown';

export type Theme = 'light' | 'dark';
export type Kind = 'wine' | 'vintages' | 'restaurants';

/** One dot: a wine tasted, or a meal at a restaurant */
export interface YearItem {
	date: string;
	seq?: number | null;
	/** what the mosaic groups by: the wine's region, the meal's country */
	group: string | null;
	/** the wine's colour (its cork) */
	color?: string | null;
	/** the restaurant's Michelin stars */
	stars?: number;
	/** a wine's vintage ("2019", "NV", "NV - 2022") */
	vintage?: string;
	/** a meal's restaurant (its id) and name: its meals become one circle, sized by them */
	place?: string;
	name?: string;
}

interface Kit {
	title: string;
	unit: [string, string];
	groups: [string, string];
	unknown: string;
	label: (g: string) => string;
}
const KITS: Record<Kind, Kit> = {
	wine: { title: 'in wine', unit: ['wine', 'wines'], groups: ['region', 'regions'], unknown: 'Region unknown', label: regionLabel },
	vintages: { title: 'in wine', unit: ['wine', 'wines'], groups: ['vintage', 'vintages'], unknown: 'Region unknown', label: regionLabel },
	restaurants: { title: 'in restaurants', unit: ['meal', 'meals'], groups: ['country', 'countries'], unknown: 'Country unknown', label: (g) => g }
};
// a country's colour: by its rank in the year (the legend's), the rest a quiet grey
const COUNTRY_COLORS = ['#c9506b', '#e39b3c', '#5b8fd1', '#6aa86a', '#9b6bc2', '#d9774a', '#45a9a0', '#c4ad3f', '#d46fa6', '#7c93b4', '#a3785a'];
const REST = '#9a9893';

interface Dot {
	fill: string;
	cork: string | null;
	stars: number;
	date: string;
	ax: number; ay: number; // in its month's column
	bx: number; by: number; // in the mosaic
	rb: number; // its radius there (a restaurant's: by its meals)
	vx?: number; vy?: number; vr?: number; move2?: number; // vintages: its column, after the mosaic
	ranked?: boolean; // its restaurant ranked: its number (and name) on it, not its plate or stars
	appear: number; // when it pops in
	move: number; // when it starts for the mosaic
}
interface LegendRow { fill: string; name: string; count: number; share: number; more?: boolean }
/** a restaurant's circle; ranked (its number on it, in the list), named in it when there's room */
interface Bubble { x: number; y: number; r: number; name: string; meals: number; stars: number; fill: string; rank?: number; named?: boolean }
const RANKED = 12; // the list's rows, two columns

export interface YearLayout {
	kind: Kind;
	year: number;
	count: number;
	groups: number;
	stars: number[]; // meals at 1, 2 and 3 stars
	rA: number; // a dot's radius by month
	rB: number; // ...in the mosaic
	dots: Dot[];
	bubbles: Bubble[];
	restaurants: number;
	months: { x: number; label: string }[];
	monthsY: number;
	legend: LegendRow[];
	legendY: number;
	/** restaurants: the ranked ones, by meals */
	ranked: Bubble[];
	rankY: number;
	/** vintages: the columns' labels, the axis, the line of figures under it */
	vint: { cols: { x: number; label: string }[]; axisY: number; stats: string; vintages: number } | null;
}

// the timeline, in seconds
const APPEAR = [0.6, 6.6];
const HOLD = 1.0;
const MOVE = 1.6;
const STAGGER = 0.9;
const MOVE_AT = APPEAR[1] + HOLD;
const SETTLED = MOVE_AT + STAGGER + MOVE;
// vintages: the region mosaic held a while, then the wines on to their vintage's column
const MOVE2_AT = SETTLED + 2.6;
const SETTLED2 = MOVE2_AT + STAGGER + MOVE;
const END = 3.2;
// the vintages' video starts where the regions' ends, on the settled mosaic: no months
const VINT_FROM = SETTLED + 0.2;
export const duration = (L: YearLayout) => (L.vint ? SETTLED2 - VINT_FROM : SETTLED) + END;

const TOP = 250; // the dots' area, under the title
const BOTTOM = H - 150; // above the mark

/** The year's dots, laid out twice (by month, then by group), and the legend. Each layout its own dot size. */
export function layout(rows: YearItem[], year: number, kind: Kind): YearLayout {
	const kit = KITS[kind];
	const list = rows
		.filter((t) => t.date?.startsWith(String(year)))
		.sort((a, b) => a.date.localeCompare(b.date) || (a.seq ?? 0) - (b.seq ?? 0));
	const n = list.length;
	const width = W - 2 * PAD;

	// by group: the largest first, the unknown last; the starred first within one (then by date)
	const byGroup = new Map<string, YearItem[]>();
	for (const t of list) {
		const g = t.group || UNKNOWN;
		byGroup.set(g, [...(byGroup.get(g) ?? []), t]);
	}
	const groups = [...byGroup.entries()].sort((a, b) =>
		a[0] === UNKNOWN ? 1 : b[0] === UNKNOWN ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0])
	);
	for (const [, ts] of groups) ts.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || a.date.localeCompare(b.date));

	const named = groups.length > LEGEND_ROWS * 2 ? LEGEND_ROWS * 2 - 1 : groups.length;
	const fillOf = new Map<string, string>(
		groups.map(([g], i) => [
			g,
			g === UNKNOWN ? FALLBACK_REGION : kind !== 'restaurants' ? (regionColor(g) ?? FALLBACK_REGION) : i < named ? COUNTRY_COLORS[i % COUNTRY_COLORS.length] : REST
		])
	);
	const starred = [1, 2, 3].map((s) => list.filter((t) => (t.stars ?? 0) === s).length);
	const starLine = kind === 'restaurants' && starred.some(Boolean) ? 56 : 0;
	const legendLines = Math.min(LEGEND_ROWS, Math.ceil((named + (groups.length > named ? 1 : 0)) / 2));
	// restaurants: the countries on a line or two (chips), the ranked restaurants under them
	const ranking = kind === 'restaurants' ? rankable(list) : 0;
	const chipRows = kind === 'restaurants' ? chipLines(groups.slice(0, named).map(([g]) => g), groups.length > named, width) : 0;
	const legendH = kind === 'restaurants' ? chipRows * 40 + 18 + Math.ceil(ranking / 2) * 42 + starLine : legendLines * 46 + starLine;

	// by month: columns of dots, filled from the bottom
	const gap = 10;
	const colW = (width - 11 * gap) / 12;
	const perMonth = Array.from({ length: 12 }, () => 0);
	for (const t of list) perMonth[+t.date.slice(5, 7) - 1]++;
	const tallest = Math.max(1, ...perMonth);
	const heightA = BOTTOM - TOP - 50;
	const heightB = BOTTOM - TOP - legendH - 40;
	const largest = (fits: (p: number) => boolean) => {
		let p = 64;
		while (p > 4 && !fits(p)) p -= 0.25;
		return p;
	};
	const pitch = largest((p) => Math.ceil(tallest / Math.max(1, Math.floor(colW / p))) * p <= heightA);
	const pitchB = largest((p) => Math.ceil(n / Math.floor(width / p)) * p <= heightB);

	const k = Math.max(1, Math.floor(colW / pitch));
	const baseA = TOP + heightA; // the columns' foot
	const filled = Array.from({ length: 12 }, () => 0);
	const monthX = (m: number) => PAD + m * (colW + gap) + (colW - k * pitch) / 2;

	const cols = Math.floor(width / pitchB);
	// restaurants: a circle each (its meals' area), packed by country; wines: the grid
	const packed = kind === 'restaurants' ? pack(groups, width, heightB, fillOf) : null;
	const blockH = packed ? packed.height : Math.ceil(n / cols) * pitchB;
	const left = PAD + (width - Math.min(cols, n) * pitchB) / 2;
	// the mosaic and its legend, centred together
	const topB = TOP + Math.max(0, (BOTTOM - TOP - (blockH + 46 + legendH)) / 2);

	const order = new Map<YearItem, number>();
	groups.flatMap(([, ts]) => ts).forEach((t, i) => order.set(t, i));
	const vint = kind === 'vintages' ? vintageColumns(list, order, width) : null;

	const dots: Dot[] = list.map((t, i) => {
		const m = +t.date.slice(5, 7) - 1;
		const j = filled[m]++;
		const b = order.get(t)!;
		return {
			fill: fillOf.get(t.group || UNKNOWN)!,
			cork: kind !== 'restaurants' ? (t.color ? typeColor(t.color) : 'rgba(0,0,0,0.18)') : null,
			stars: t.stars ?? 0,
			date: t.date,
			ax: monthX(m) + (j % k) * pitch + pitch / 2,
			ay: baseA - Math.floor(j / k) * pitch - pitch / 2,
			...(packed
				? (({ x, y, r, rank }) => ({ bx: PAD + x, by: topB + y, rb: r, ranked: !!rank }))(packed.at.get(t.place ?? '')!)
				: { bx: left + (b % cols) * pitchB + pitchB / 2, by: topB + Math.floor(b / cols) * pitchB + pitchB / 2, rb: pitchB * 0.42 }),
			appear: APPEAR[0] + ((APPEAR[1] - APPEAR[0]) * i) / Math.max(1, n),
			move: MOVE_AT + (STAGGER * b) / Math.max(1, n),
			...(vint && (({ bx, by, rb, order }) => ({ vx: bx, vy: by, vr: rb, move2: MOVE2_AT + (STAGGER * order) / Math.max(1, n) }))(vint.at.get(t)!))
		};
	});

	const rest = groups.slice(named);
	const restCount = rest.reduce((s, [, ts]) => s + ts.length, 0);
	return {
		kind,
		year,
		count: n,
		groups: groups.filter(([g]) => g !== UNKNOWN).length,
		stars: starred,
		rA: pitch * 0.42,
		rB: pitchB * 0.42,
		dots,
		bubbles: packed ? packed.bubbles.map((u) => ({ ...u, x: PAD + u.x, y: topB + u.y })) : [],
		restaurants: packed ? packed.bubbles.length : 0,
		months: MONTHS.map((label, m) => ({ x: monthX(m) + (k * pitch) / 2, label })),
		monthsY: baseA + 34,
		legend: [
			...groups.slice(0, named).map(([g, ts]) => ({
				fill: fillOf.get(g)!,
				name: g === UNKNOWN ? kit.unknown : kit.label(g),
				count: ts.length,
				share: ts.length / Math.max(1, n)
			})),
			...(rest.length ? [{ fill: REST, name: `${rest.length} more ${(kind === 'vintages' ? KITS.wine : kit).groups[1]}`, count: restCount, share: restCount / Math.max(1, n), more: true }] : [])
		],
		legendY: topB + blockH + 46,
		ranked: packed ? packed.bubbles.filter((u) => u.rank).sort((a, b) => a.rank! - b.rank!).map((u) => ({ ...u, x: PAD + u.x, y: topB + u.y })) : [],
		rankY: topB + blockH + 46 + chipRows * 40 + 18,
		vint: vint && { cols: vint.cols, axisY: vint.axisY, stats: vint.stats, vintages: vint.vintages }
	};
}

/** Vintages, every one: a column each, oldest to newest, then non-vintage ("NV"). To fit them all at one dot size,
 * a column is capped in height and grows sideways instead: a vintage drunk often makes a wider column (its dots
 * read as an area). The dot is the largest that fits the lot in the width. Where vintages skip years, a wider gap.
 * In a column the wines by region (the year's order), filled from the foot. Where each wine goes, labels, figures. */
function vintageColumns(list: YearItem[], regionOrder: Map<YearItem, number>, width: number) {
	const yearOf = (t: YearItem) => {
		const v = (t.vintage ?? '').slice(0, 4);
		return /^\d{4}$/.test(v) ? +v : null;
	};
	const years = list.map(yearOf).filter((y): y is number => y !== null).sort((a, b) => a - b);
	const distinct = [...new Set(years)];
	const nv = list.length - years.length;
	const labels = [...distinct.map(String), ...(nv ? ['NV'] : [])];
	const index = new Map(distinct.map((y, i) => [y, i]));
	const cols = labels.map(() => [] as YearItem[]);
	for (const t of list) {
		const y = yearOf(t);
		cols[y === null ? labels.length - 1 : index.get(y)!].push(t);
	}
	for (const c of cols) c.sort((a, b) => regionOrder.get(a)! - regionOrder.get(b)!);
	// the gap before each column: a skip in the years (or before NV) a wider one
	// (by the dot's size: a wide column needs room either side to read as one)
	const skips = labels.map((l, i) => i > 0 && (l === 'NV' || +l - +labels[i - 1] > 1));
	const gapsAt = (p: number) => labels.map((_, i) => (i === 0 ? 0 : p * 0.55 + (skips[i] ? 10 : 0)));
	const total = (p: number) => across(p).reduce((a, b) => a + b, 0) * p + gapsAt(p).reduce((a, b) => a + b, 0);
	const height = BOTTOM - TOP - 130; // under it: the years, then the figures
	const across = (p: number) => {
		const rows = Math.max(1, Math.floor(height / p));
		return cols.map((c) => Math.max(1, Math.ceil(c.length / rows)));
	};
	let p = 48;
	while (p > 3 && total(p) > width) p -= 0.25;
	const ks = across(p);
	const gaps = gapsAt(p);
	const used = total(p);
	const base = TOP + height;
	const xs: number[] = []; // each column's left edge
	let cx = PAD + (width - used) / 2;
	ks.forEach((k, i) => {
		cx += gaps[i];
		xs.push(cx);
		cx += k * p;
	});
	const at = new Map<YearItem, { bx: number; by: number; rb: number; order: number }>();
	let order = 0;
	cols.forEach((c, ci) => {
		// fill row by row, as wide as the column
		const k = ks[ci];
		c.forEach((t, j) => at.set(t, { bx: xs[ci] + (j % k) * p + p / 2, by: base - Math.floor(j / k) * p - p / 2, rb: p * 0.42, order: order++ }));
	});
	// the figures: the oldest, the most drunk, the median vintage, the non-vintage
	const counts = new Map<number, number>();
	for (const y of years) counts.set(y, (counts.get(y) ?? 0) + 1);
	const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
	const stats = [
		years.length ? `Oldest ${years[0]}` : '',
		top ? `most drunk ${top[0]} (${top[1]})` : '',
		years.length ? `median ${years[Math.floor(years.length / 2)]}` : '',
		nv ? `${nv} NV` : ''
	].filter(Boolean).join(' · ');
	// labels where they don't touch: NV, the oldest and newest, every fifth year, the first after a skip, the rest
	const x = (i: number) => xs[i] + (ks[i] * p) / 2;
	const wide = (l: string) => l.length * 11.5;
	const last = distinct.length - 1;
	const rank = (l: string, i: number) =>
		l === 'NV' || i === 0 ? 0 : i === last ? 1 : +l % 5 === 0 ? 2 : skips[i] ? 3 : 4;
	const kept: number[] = [];
	labels
		.map((_, i) => i)
		.sort((a, b) => rank(labels[a], a) - rank(labels[b], b) || a - b)
		.forEach((i) => {
			if (kept.every((j) => Math.abs(x(i) - x(j)) > (wide(labels[i]) + wide(labels[j])) / 2 + 8)) kept.push(i);
		});
	return {
		at,
		cols: labels.map((label, i) => ({ x: x(i), label: kept.includes(i) ? label : '' })),
		axisY: base + 34,
		stats,
		vintages: counts.size
	};
}

const byMeals = (a: { meals: number; stars: number; name: string }, b: { meals: number; stars: number; name: string }) =>
	b.meals - a.meals || b.stars - a.stars || a.name.localeCompare(b.name);

/** How many restaurants the list ranks (as pack() picks them), for its height before the packing */
function rankable(list: YearItem[]): number {
	const meals = new Map<string, { n: number; stars: number }>();
	for (const t of list) {
		const m = meals.get(t.place ?? '') ?? { n: 0, stars: t.stars ?? 0 };
		m.n++;
		meals.set(t.place ?? '', m);
	}
	const v = [...meals.values()];
	const three = Math.min(RANKED, v.filter((m) => m.stars === 3).length);
	return Math.min(RANKED, three + v.filter((m) => m.stars !== 3 && m.n > 1).length);
}

// the countries as chips: a dot, the name, the count and share; wrapped to the width (widths as drawn, near enough)
const chipWidth = (name: string) => 36 + name.length * 13.5 + 96;
function chipLines(names: string[], more: boolean, width: number): number {
	let lines = names.length || more ? 1 : 0;
	let x = 0;
	for (const w of [...names.map(chipWidth), ...(more ? [chipWidth('99 more countries')] : [])]) {
		if (x && x + w > width) (lines++, (x = 0));
		x += w + 28;
	}
	return lines;
}

/** Circles placed one by one, the largest first, each as near the middle as it fits (along a spiral, a little wider
 * than tall, for a page wider than its room); returns their centres around (0, 0). */
function spiral(radii: number[], gap: number, wide = 1.35): [number, number][] {
	const at: [number, number][] = [];
	for (const r of radii) {
		if (!at.length) {
			at.push([0, 0]);
			continue;
		}
		const step = Math.max(r, gap) * 0.25;
		for (let t = 0; ; t += step / Math.max(1, Math.sqrt(t))) {
			const d = (t * step) / 6;
			const x = d * Math.cos(t) * wide;
			const y = d * Math.sin(t);
			if (at.every(([px, py], j) => Math.hypot(px - x, py - y) >= radii[j] + r + gap)) {
				at.push([x, y]);
				break;
			}
		}
	}
	return at;
}

/** The restaurants' circles (area by meals), packed within their country, the countries packed together; scaled to
 * fit width x height. Where each restaurant's circle is, and which to name. */
function pack(groups: [string, YearItem[]][], width: number, height: number, fillOf: Map<string, string>) {
	type R = { place: string; name: string; meals: number; stars: number; r: number; x: number; y: number; fill: string };
	const clusters = groups.map(([g, ts]) => {
		const by = new Map<string, R>();
		for (const t of ts) {
			const key = t.place ?? t.name ?? '';
			const r = by.get(key) ?? { place: key, name: t.name ?? '', meals: 0, stars: t.stars ?? 0, r: 0, x: 0, y: 0, fill: fillOf.get(g) ?? REST };
			r.meals++;
			by.set(key, r);
		}
		const rs = [...by.values()].sort((a, b) => b.meals - a.meals || b.stars - a.stars);
		for (const r of rs) r.r = Math.sqrt(r.meals);
		const at = spiral(rs.map((r) => r.r), 0.12, 1);
		rs.forEach((r, i) => ([r.x, r.y] = at[i]));
		return { rs, r: Math.max(...rs.map((r) => Math.hypot(r.x, r.y) + r.r)) };
	});
	const order = clusters.map((c, i) => i).sort((a, b) => clusters[b].r - clusters[a].r);
	// the countries a little wider than tall, as the room is
	const centres = spiral(order.map((i) => clusters[i].r), 0.35, (width / height) ** 0.5);
	const all: R[] = [];
	order.forEach((i, k) => {
		for (const r of clusters[i].rs) all.push({ ...r, x: r.x + centres[k][0], y: r.y + centres[k][1] });
	});
	const [x0, x1] = [Math.min(...all.map((r) => r.x - r.r)), Math.max(...all.map((r) => r.x + r.r))];
	const [y0, y1] = [Math.min(...all.map((r) => r.y - r.r)), Math.max(...all.map((r) => r.y + r.r))];
	const k = Math.min(width / (x1 - x0), height / (y1 - y0), 60); // a single meal no larger than 60 px across
	const ox = (width - (x1 - x0) * k) / 2;
	const at = new Map<string, Bubble>();
	const bubbles: Bubble[] = all.map((r) => {
		const b: Bubble = { x: ox + (r.x - x0) * k, y: (r.y - y0) * k, r: r.r * k * 0.98, name: r.name, meals: r.meals, stars: r.stars, fill: r.fill };
		at.set(r.place, b);
		return b;
	});
	// ranked: every three-star, then the most visited (more than once), a dozen in all; by meals. Named in their
	// circle when there's room
	const three = bubbles.filter((u) => u.stars === 3);
	const most = bubbles.filter((u) => u.stars !== 3 && u.meals > 1).sort(byMeals);
	[...three.sort(byMeals).slice(0, RANKED), ...most].slice(0, Math.max(RANKED, 0)).sort(byMeals).forEach((u, i) => {
		u.rank = i + 1;
		u.named = u.r >= 46;
	});
	return { at, bubbles, height: (y1 - y0) * k };
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => (x >= 0.095 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1).replace(/\.0$/, '')}%`);
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** Up to `most` lines no wider than max, words kept whole; the last cut with … */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, most: number): string[] {
	const lines: string[] = [];
	let line = '';
	for (const word of text.replace(/\s*\(.*\)\s*/g, ' ').trim().split(/\s+/)) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width > max && line) {
			lines.push(line);
			line = word;
		} else line = next;
	}
	if (line) lines.push(line);
	if (lines.length <= most) return lines;
	let last = lines[most - 1];
	while (last.length > 1 && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1).trimEnd();
	return [...lines.slice(0, most - 1), `${last}…`];
}

const counted = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;

function palette(theme: Theme) {
	return theme === 'dark'
		? { bg: '#1f1c22', ink: '#f6f1ee', soft: 'rgba(246,241,238,0.62)', faint: 'rgba(246,241,238,0.14)', star: '#f2c14e' }
		: { bg: '#f7f4f2', ink: '#1b1716', soft: 'rgba(27,23,22,0.6)', faint: 'rgba(27,23,22,0.1)', star: '#c99712' };
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
	ctx.beginPath();
	for (let i = 0; i < 10; i++) {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const rr = i % 2 ? r * 0.45 : r;
		ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
	}
	ctx.closePath();
	ctx.fill();
}

/** A wine: a bottle end-on (its cork). A meal: a plate (its rim), its stars on it in white. */
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, d: Pick<Dot, 'fill' | 'cork' | 'stars'>) {
	ctx.beginPath();
	ctx.arc(x, y, r, 0, Math.PI * 2);
	ctx.fillStyle = d.fill;
	ctx.fill();
	if (r < 3) return;
	if (d.cork) {
		ctx.beginPath();
		ctx.arc(x, y, r * 0.36, 0, Math.PI * 2);
		ctx.fillStyle = d.cork;
		ctx.fill();
		return;
	}
	if (d.stars < 0) return; // plain: a name goes on it
	if (!d.stars) {
		ctx.beginPath();
		ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
		ctx.strokeStyle = 'rgba(255,255,255,0.4)';
		ctx.lineWidth = Math.max(1, r * 0.1);
		ctx.stroke();
		return;
	}
	ctx.fillStyle = '#ffffff';
	const s = r * (d.stars === 1 ? 0.62 : 0.4);
	const at: [number, number][] =
		d.stars === 1 ? [[0, 0.04]] : d.stars === 2 ? [[-0.4, 0.04], [0.4, 0.04]] : [[0, -0.36], [-0.4, 0.3], [0.4, 0.3]];
	for (const [dx, dy] of at) star(ctx, x + dx * r, y + dy * r, s);
}

type Palette = ReturnType<typeof palette>;

/** Restaurants' legend: the countries as chips, the ranked restaurants in two columns (number, name, stars, meals),
 * the year's stars under them */
function restaurantLegend(ctx: CanvasRenderingContext2D, L: YearLayout, p: Palette, lg: number) {
	ctx.globalAlpha = lg;
	const drift = 12 * (1 - lg);
	const width = W - 2 * PAD;
	// the countries
	let x = PAD;
	let y = L.legendY + drift;
	for (const row of L.legend) {
		const figures = `${row.count} · ${pct(row.share)}`;
		ctx.font = `500 23px ${SANS}`;
		const nw = ctx.measureText(row.name).width;
		ctx.font = `400 21px ${SANS}`;
		const w = 30 + nw + 10 + ctx.measureText(figures).width;
		if (x > PAD && x + w > PAD + width) (x = PAD), (y += 40);
		if (row.more) {
			ctx.strokeStyle = p.soft;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.arc(x + 10, y - 8, 9, 0, Math.PI * 2);
			ctx.stroke();
		} else dot(ctx, x + 10, y - 8, 10, { fill: row.fill, cork: null, stars: 0 });
		ctx.textAlign = 'left';
		ctx.fillStyle = p.ink;
		ctx.font = `500 23px ${SANS}`;
		ctx.fillText(row.name, x + 30, y);
		ctx.fillStyle = p.soft;
		ctx.font = `400 21px ${SANS}`;
		ctx.fillText(figures, x + 30 + nw + 10, y);
		x += w + 28;
	}
	// the ranked restaurants, down the left column then the right
	const colW = (width - 48) / 2;
	const perCol = Math.ceil(L.ranked.length / 2);
	L.ranked.forEach((u, i) => {
		const cx = PAD + Math.floor(i / perCol) * (colW + 48);
		const cy = L.rankY + (i % perCol) * 42 + drift;
		dot(ctx, cx + 14, cy - 8, 15, { fill: u.fill, cork: null, stars: -1 });
		ctx.textAlign = 'center';
		ctx.fillStyle = '#ffffff';
		ctx.font = `700 16px ${SANS}`;
		ctx.fillText(String(u.rank), cx + 14, cy - 2);
		const meals = String(u.meals);
		ctx.font = `400 22px ${SANS}`;
		const mw = ctx.measureText(meals).width;
		const starsW = u.stars ? u.stars * 17 + 8 : 0;
		ctx.textAlign = 'left';
		ctx.fillStyle = p.ink;
		ctx.font = `500 23px ${SANS}`;
		let name = u.name.split(/\s+[|·–—]\s+/)[0].replace(/\s*\(.*\)\s*/g, ' ').trim();
		const room = colW - 40 - starsW - mw - 14;
		while (name.length > 3 && ctx.measureText(name).width > room) name = `${name.slice(0, -2).trimEnd()}…`;
		ctx.fillText(name, cx + 40, cy);
		const nx = cx + 40 + ctx.measureText(name).width + 10;
		ctx.fillStyle = p.star;
		for (let k = 0; k < u.stars; k++) star(ctx, nx + 8 + k * 17, cy - 8, 8);
		ctx.textAlign = 'right';
		ctx.fillStyle = p.soft;
		ctx.font = `400 22px ${SANS}`;
		ctx.fillText(meals, cx + colW, cy);
	});
	// the year's stars
	if (L.stars.some(Boolean)) {
		const sy = L.rankY + perCol * 42 + 26 + drift;
		let sx = PAD;
		ctx.textAlign = 'left';
		for (const s of [3, 2, 1]) {
			const c = L.stars[s - 1];
			if (!c) continue;
			ctx.fillStyle = p.star;
			for (let i = 0; i < s; i++) star(ctx, sx + 11 + i * 24, sy - 9, 11);
			sx += s * 24 + 8;
			ctx.fillStyle = p.ink;
			ctx.font = `500 25px ${SANS}`;
			ctx.fillText(`${c} ${c === 1 ? 'meal' : 'meals'}`, sx, sy);
			sx += ctx.measureText(`${c} ${c === 1 ? 'meal' : 'meals'}`).width + 36;
		}
		const total = L.stars[0] + 2 * L.stars[1] + 3 * L.stars[2];
		ctx.fillStyle = p.soft;
		ctx.font = `400 23px ${SANS}`;
		ctx.textAlign = 'right';
		ctx.fillText(`${total} Michelin ${total === 1 ? 'star' : 'stars'}`, W - PAD, sy);
	}
	ctx.globalAlpha = 1;
}

/** The picture at time t (seconds); past the end, the settled mosaic. */
export function draw(ctx: CanvasRenderingContext2D, L: YearLayout, t: number, theme: Theme) {
	if (L.vint) t += VINT_FROM;
	const p = palette(theme);
	const kit = KITS[L.kind];
	ctx.globalAlpha = 1;
	ctx.fillStyle = p.bg;
	ctx.fillRect(0, 0, W, H);
	ctx.textBaseline = 'alphabetic';

	// the title
	ctx.globalAlpha = clamp(t / 0.6);
	ctx.fillStyle = p.ink;
	ctx.textAlign = 'left';
	ctx.font = `600 112px ${SERIF}`;
	ctx.fillText(String(L.year), PAD, 168);
	const yw = ctx.measureText(String(L.year)).width;
	ctx.font = `italic 400 52px ${SERIF}`;
	ctx.fillStyle = p.soft;
	ctx.fillText(kit.title, PAD + yw + 22, 168);

	// the running count and date, then the year's figures
	const shown = L.dots.filter((d) => d.appear <= t);
	const last = shown.at(-1);
	const phaseB = clamp((t - MOVE_AT) / 0.5);
	ctx.textAlign = 'right';
	if (phaseB < 1 && last) {
		ctx.globalAlpha = 1 - phaseB;
		ctx.fillStyle = p.ink;
		ctx.font = `500 30px ${SANS}`;
		ctx.fillText(counted(shown.length, kit.unit), W - PAD, 122);
		ctx.fillStyle = p.soft;
		ctx.font = `400 26px ${SANS}`;
		ctx.fillText(dayFmt.format(new Date(`${last.date}T00:00:00Z`)), W - PAD, 162);
	}
	if (phaseB > 0) {
		ctx.globalAlpha = phaseB;
		ctx.fillStyle = p.ink;
		ctx.font = `500 30px ${SANS}`;
		ctx.fillText(counted(L.count, kit.unit), W - PAD, 122);
		ctx.fillStyle = p.soft;
		ctx.font = `400 26px ${SANS}`;
		ctx.fillText(
			L.restaurants
				? `${counted(L.restaurants, ['restaurant', 'restaurants'])} · ${counted(L.groups, kit.groups)}`
				: L.vint && t >= MOVE2_AT
					? counted(L.vint.vintages, kit.groups)
					: counted(L.groups, KITS.wine.groups),
			W - PAD, 162
		);
	}

	// the months under their columns, gone as the dots leave
	ctx.globalAlpha = clamp(t / 0.6) * (1 - clamp((t - MOVE_AT + 0.2) / 0.4));
	if (ctx.globalAlpha > 0) {
		ctx.textAlign = 'center';
		ctx.font = `500 24px ${SANS}`;
		ctx.fillStyle = p.soft;
		for (const m of L.months) ctx.fillText(m.label, m.x, L.monthsY);
		ctx.fillStyle = p.faint;
		ctx.fillRect(PAD, L.monthsY - 30, W - 2 * PAD, 2);
	}

	// the dots
	ctx.globalAlpha = 1;
	for (const d of L.dots) {
		const a = clamp((t - d.appear) / 0.25);
		if (!a) continue;
		const m = ease(clamp((t - d.move) / MOVE));
		const x = d.ax + (d.bx - d.ax) * m;
		const y = d.ay + (d.by - d.ay) * m - Math.sin(Math.PI * m) * 40; // a little arc on the way
		let r = L.rA + (d.rb - L.rA) * m ** 3; // grown as it lands: no blob on the way
		let [px, py] = [x, y];
		if (d.move2 !== undefined) {
			const m2 = ease(clamp((t - d.move2) / MOVE));
			px += (d.vx! - x) * m2;
			py += (d.vy! - y) * m2 - Math.sin(Math.PI * m2) * 30;
			r += (d.vr! - r) * m2;
		}
		const plain = d.ranked && t >= SETTLED - 0.4; // its number about to show
		dot(ctx, px, py, r * (a < 1 ? 0.4 + 0.6 * ease(a) + 0.15 * Math.sin(Math.PI * a) : 1), plain ? { ...d, cork: null, stars: -1 } : d);
	}

	// the ranked restaurants: in a large circle its stars, name and "#1 · 11 meals"; in a small one its number
	const nm = clamp((t - (SETTLED - 0.4)) / 0.6);
	if (nm > 0 && L.ranked.length) {
		ctx.globalAlpha = nm;
		ctx.textAlign = 'center';
		for (const u of L.ranked) {
			ctx.fillStyle = '#ffffff';
			if (!u.named) {
				const size = Math.max(14, u.r * 0.9);
				const lift = u.stars && u.r >= 22 ? u.r * 0.22 : 0;
				if (lift) {
					const s = u.r * 0.17;
					for (let i = 0; i < u.stars; i++) star(ctx, u.x + (i - (u.stars - 1) / 2) * s * 2.3, u.y - u.r * 0.5, s);
				}
				ctx.font = `700 ${size}px ${SANS}`;
				ctx.fillText(String(u.rank), u.x, u.y + size * 0.36 + lift);
				continue;
			}
			const size = Math.min(26, Math.max(16, u.r * 0.26));
			ctx.font = `600 ${size}px ${SANS}`;
			// "Le Clos | Wine House": its first part
			const lines = fit(ctx, u.name.split(/\s+[|·–—]\s+/)[0], u.r * 1.6, u.r >= 70 ? 3 : 2);
			// the stars above the name, smaller; the rank and meals under it
			const top = u.y - ((lines.length - 1) * size * 1.1) / 2 + size * 0.35 + (u.stars ? size * 0.55 : -size * 0.2);
			if (u.stars) {
				const s = size * 0.42;
				for (let i = 0; i < u.stars; i++) star(ctx, u.x + (i - (u.stars - 1) / 2) * s * 2.3, top - size * 1.25, s);
			}
			lines.forEach((line, i) => ctx.fillText(line, u.x, top + i * size * 1.1));
			ctx.font = `400 ${size * 0.78}px ${SANS}`;
			ctx.fillStyle = 'rgba(255,255,255,0.85)';
			ctx.fillText(`#${u.rank} · ${u.meals} meals`, u.x, top + lines.length * size * 1.1 + size * 0.05);
		}
		ctx.globalAlpha = 1;
	}

	// the legend, in two columns; the stars under it
	const lg = clamp((t - (SETTLED - 0.6)) / 0.8);
	if (lg > 0 && L.kind === 'restaurants') restaurantLegend(ctx, L, p, lg);
	else if (L.vint && t >= MOVE2_AT) {
		// the vintages' axis as they land, the figures once settled
		const lg = clamp((t - (SETTLED2 - 0.6)) / 0.8);
		const ax = clamp((t - (MOVE2_AT + STAGGER)) / 0.6);
		if (ax > 0) {
			ctx.globalAlpha = ax;
			ctx.fillStyle = p.faint;
			ctx.fillRect(PAD, L.vint.axisY - 30, W - 2 * PAD, 2);
			ctx.textAlign = 'center';
			ctx.fillStyle = p.soft;
			ctx.font = `500 21px ${SANS}`;
			for (const c of L.vint.cols) if (c.label) ctx.fillText(c.label, c.x, L.vint.axisY);
		}
		if (lg > 0) {
			ctx.globalAlpha = lg;
			ctx.fillStyle = p.ink;
			ctx.font = `500 25px ${SANS}`;
			ctx.textAlign = 'center';
			ctx.fillText(L.vint.stats, W / 2, L.vint.axisY + 58 + 12 * (1 - lg));
		}
		ctx.globalAlpha = 1;
	}
	else if (lg > 0) {
		// (vintages: the regions' legend, gone as the wines leave for their vintages)
		ctx.globalAlpha = lg * (L.vint ? 1 - clamp((t - (MOVE2_AT - 0.4)) / 0.4) : 1);
		const colW = (W - 2 * PAD - 48) / 2;
		const perCol = Math.ceil(L.legend.length / 2);
		const drift = 12 * (1 - lg);
		L.legend.forEach((row, i) => {
			const x = PAD + Math.floor(i / perCol) * (colW + 48);
			const y = L.legendY + (i % perCol) * 46 + drift;
			if (row.more) {
				ctx.strokeStyle = p.soft;
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.arc(x + 12, y - 9, 10, 0, Math.PI * 2);
				ctx.stroke();
			} else dot(ctx, x + 12, y - 9, 12, { fill: row.fill, cork: L.kind !== 'restaurants' ? p.bg : null, stars: 0 });
			const figures = `${row.count} · ${pct(row.share)}`;
			ctx.font = `400 23px ${SANS}`;
			const fw = ctx.measureText(figures).width;
			ctx.textAlign = 'left';
			ctx.fillStyle = p.ink;
			ctx.font = `500 25px ${SANS}`;
			let name = row.name;
			while (name.length > 3 && ctx.measureText(name).width > colW - 56 - fw) name = `${name.slice(0, -2).trimEnd()}…`;
			ctx.fillText(name, x + 36, y);
			ctx.textAlign = 'right';
			ctx.fillStyle = p.soft;
			ctx.font = `400 23px ${SANS}`;
			ctx.fillText(figures, x + colW, y);
		});
	}

	// the mark
	ctx.globalAlpha = clamp(t / 0.6);
	ctx.textAlign = 'left';
	ctx.fillStyle = p.soft;
	ctx.font = `600 28px ${BRAND}`;
	ctx.fillText('winelib', PAD, H - 64);
	ctx.globalAlpha = 1;
}
