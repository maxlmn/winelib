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
export type Kind = 'wine' | 'restaurants';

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
	named?: boolean; // its restaurant named in its circle: no plate or stars drawn under the name
	appear: number; // when it pops in
	move: number; // when it starts for the mosaic
}
interface LegendRow { fill: string; name: string; count: number; share: number; more?: boolean }
/** a restaurant's circle, named when there's room in it */
interface Bubble { x: number; y: number; r: number; name: string; meals: number; stars: number; named?: boolean }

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
}

// the timeline, in seconds
const APPEAR = [0.6, 6.6];
const HOLD = 1.0;
const MOVE = 1.6;
const STAGGER = 0.9;
const MOVE_AT = APPEAR[1] + HOLD;
const SETTLED = MOVE_AT + STAGGER + MOVE;
export const DURATION = SETTLED + 3.2;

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
			g === UNKNOWN ? FALLBACK_REGION : kind === 'wine' ? (regionColor(g) ?? FALLBACK_REGION) : i < named ? COUNTRY_COLORS[i % COUNTRY_COLORS.length] : REST
		])
	);
	const starred = [1, 2, 3].map((s) => list.filter((t) => (t.stars ?? 0) === s).length);
	const starLine = kind === 'restaurants' && starred.some(Boolean) ? 56 : 0;
	const legendLines = Math.min(LEGEND_ROWS, Math.ceil((named + (groups.length > named ? 1 : 0)) / 2));
	const legendH = legendLines * 46 + starLine;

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
	const packed = kind === 'restaurants' ? pack(groups, width, heightB) : null;
	const blockH = packed ? packed.height : Math.ceil(n / cols) * pitchB;
	const left = PAD + (width - Math.min(cols, n) * pitchB) / 2;
	// the mosaic and its legend, centred together
	const topB = TOP + Math.max(0, (BOTTOM - TOP - (blockH + 46 + legendH)) / 2);

	const order = new Map<YearItem, number>();
	groups.flatMap(([, ts]) => ts).forEach((t, i) => order.set(t, i));

	const dots: Dot[] = list.map((t, i) => {
		const m = +t.date.slice(5, 7) - 1;
		const j = filled[m]++;
		const b = order.get(t)!;
		return {
			fill: fillOf.get(t.group || UNKNOWN)!,
			cork: kind === 'wine' ? (t.color ? typeColor(t.color) : 'rgba(0,0,0,0.18)') : null,
			stars: t.stars ?? 0,
			date: t.date,
			ax: monthX(m) + (j % k) * pitch + pitch / 2,
			ay: baseA - Math.floor(j / k) * pitch - pitch / 2,
			...(packed
				? (({ x, y, r, named }) => ({ bx: PAD + x, by: topB + y, rb: r, named }))(packed.at.get(t.place ?? '')!)
				: { bx: left + (b % cols) * pitchB + pitchB / 2, by: topB + Math.floor(b / cols) * pitchB + pitchB / 2, rb: pitchB * 0.42 }),
			appear: APPEAR[0] + ((APPEAR[1] - APPEAR[0]) * i) / Math.max(1, n),
			move: MOVE_AT + (STAGGER * b) / Math.max(1, n)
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
			...(rest.length ? [{ fill: REST, name: `${rest.length} more ${kit.groups[1]}`, count: restCount, share: restCount / Math.max(1, n), more: true }] : [])
		],
		legendY: topB + blockH + 46
	};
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
function pack(groups: [string, YearItem[]][], width: number, height: number) {
	type R = { place: string; name: string; meals: number; stars: number; r: number; x: number; y: number };
	const clusters = groups.map(([, ts]) => {
		const by = new Map<string, R>();
		for (const t of ts) {
			const key = t.place ?? t.name ?? '';
			const r = by.get(key) ?? { place: key, name: t.name ?? '', meals: 0, stars: t.stars ?? 0, r: 0, x: 0, y: 0 };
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
		const b = { x: ox + (r.x - x0) * k, y: (r.y - y0) * k, r: r.r * k * 0.98, name: r.name, meals: r.meals, stars: r.stars };
		at.set(r.place, b);
		return b;
	});
	// the largest, named (a dozen at most, met more than once, room for the name)
	[...bubbles].filter((u) => u.meals > 1 && u.r >= 46).sort((a, b) => b.meals - a.meals).slice(0, 12).forEach((u) => (u.named = true));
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

/** The picture at time t (seconds); past the end, the settled mosaic. */
export function draw(ctx: CanvasRenderingContext2D, L: YearLayout, t: number, theme: Theme) {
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
			L.restaurants ? `${counted(L.restaurants, ['restaurant', 'restaurants'])} · ${counted(L.groups, kit.groups)}` : counted(L.groups, kit.groups),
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
		const r = L.rA + (d.rb - L.rA) * m ** 3; // grown as it lands: no blob on the way
		const plain = d.named && t >= SETTLED - 0.4; // its name about to show
		dot(ctx, x, y, r * (a < 1 ? 0.4 + 0.6 * ease(a) + 0.15 * Math.sin(Math.PI * a) : 1), plain ? { ...d, cork: null, stars: -1 } : d);
	}

	// the largest restaurants named, in their circle, once they've settled
	const nm = clamp((t - (SETTLED - 0.4)) / 0.6);
	if (nm > 0 && L.bubbles.length) {
		ctx.globalAlpha = nm;
		ctx.textAlign = 'center';
		ctx.fillStyle = '#ffffff';
		for (const u of L.bubbles.filter((b) => b.named)) {
			const size = Math.min(26, Math.max(16, u.r * 0.26));
			ctx.font = `600 ${size}px ${SANS}`;
			// "Le Clos | Wine House": its first part
			const lines = fit(ctx, u.name.split(/\s+[|·–—]\s+/)[0], u.r * 1.6, u.r >= 70 ? 3 : 2);
			const count = `${u.meals} meals`;
			// the stars above the name, smaller; the count under it
			const top = u.y - ((lines.length - 1) * size * 1.1) / 2 + size * 0.35 + (u.stars ? size * 0.55 : -size * 0.2);
			if (u.stars) {
				const s = size * 0.42;
				for (let i = 0; i < u.stars; i++) star(ctx, u.x + (i - (u.stars - 1) / 2) * s * 2.3, top - size * 1.25, s);
			}
			lines.forEach((line, i) => ctx.fillText(line, u.x, top + i * size * 1.1));
			ctx.font = `400 ${size * 0.78}px ${SANS}`;
			ctx.fillStyle = 'rgba(255,255,255,0.85)';
			ctx.fillText(count, u.x, top + lines.length * size * 1.1 + size * 0.05);
			ctx.fillStyle = '#ffffff';
		}
		ctx.globalAlpha = 1;
	}

	// the legend, in two columns; the stars under it
	const lg = clamp((t - (SETTLED - 0.6)) / 0.8);
	if (lg > 0) {
		ctx.globalAlpha = lg;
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
			} else dot(ctx, x + 12, y - 9, 12, { fill: row.fill, cork: L.kind === 'wine' ? p.bg : null, stars: 0 });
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
		if (L.kind === 'restaurants' && L.stars.some(Boolean)) {
			// "★★★ 9   ★★ 2   ★ 7   · 40 stars"
			const y = L.legendY + perCol * 46 + 22 + drift;
			let x = PAD;
			ctx.textAlign = 'left';
			for (const s of [3, 2, 1]) {
				const c = L.stars[s - 1];
				if (!c) continue;
				ctx.fillStyle = p.star;
				for (let i = 0; i < s; i++) star(ctx, x + 11 + i * 24, y - 9, 11);
				x += s * 24 + 8;
				ctx.fillStyle = p.ink;
				ctx.font = `500 25px ${SANS}`;
				ctx.fillText(String(c), x, y);
				x += ctx.measureText(String(c)).width + 36;
			}
			const total = L.stars[0] + 2 * L.stars[1] + 3 * L.stars[2];
			ctx.fillStyle = p.soft;
			ctx.font = `400 23px ${SANS}`;
			ctx.textAlign = 'right';
			ctx.fillText(`${total} Michelin ${total === 1 ? 'star' : 'stars'}`, W - PAD, y);
		}
	}

	// the mark
	ctx.globalAlpha = clamp(t / 0.6);
	ctx.textAlign = 'left';
	ctx.fillStyle = p.soft;
	ctx.font = `600 28px ${BRAND}`;
	ctx.fillText('winelib', PAD, H - 64);
	ctx.globalAlpha = 1;
}
