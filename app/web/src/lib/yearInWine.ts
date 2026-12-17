/**
 * "A year in wine": a year's tastings as dots, drawn on a canvas so it can be saved as a picture or a video. First
 * they appear in the order they were drunk, stacked in their month's column (the year's rhythm); then they fly into
 * one mosaic, region by region, with a legend: each region's share of the year. A dot is a bottle seen end-on, as
 * everywhere in WineLib: its region's colour, the wine's colour as the cork. 1080 x 1350 (a 4:5 post).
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

export type Theme = 'light' | 'dark';
export interface YearTasting {
	date: string;
	seq: number | null;
	region: string;
	color: string | null;
}

interface Dot {
	region: string;
	fill: string;
	cork: string;
	date: string;
	ax: number; ay: number; // in its month's column
	bx: number; by: number; // in the mosaic
	appear: number; // when it pops in
	move: number; // when it starts for the mosaic
}
interface LegendRow { fill: string; cork?: string; name: string; count: number; share: number }

export interface YearLayout {
	year: number;
	count: number;
	regions: number;
	rA: number; // a dot's radius by month
	rB: number; // ...in the mosaic
	dots: Dot[];
	months: { x: number; label: string }[];
	monthsY: number;
	legend: LegendRow[];
	legendY: number;
	more: { regions: number; count: number } | null;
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
const BOTTOM = H - 150; // above the counts and the mark

/** The year's dots, laid out twice (by month, then by region), and the legend. Dot size: the largest both fit. */
export function layout(rows: YearTasting[], year: number): YearLayout {
	const list = rows
		.filter((t) => t.date?.startsWith(String(year)))
		.sort((a, b) => a.date.localeCompare(b.date) || (a.seq ?? 0) - (b.seq ?? 0));
	const n = list.length;
	const width = W - 2 * PAD;

	// by region: the most drunk first, the unknown last; chronological within one
	const byRegion = new Map<string, YearTasting[]>();
	for (const t of list) byRegion.set(t.region || 'Unknown', [...(byRegion.get(t.region || 'Unknown') ?? []), t]);
	const regions = [...byRegion.entries()].sort((a, b) => (a[0] === 'Unknown' ? 1 : b[0] === 'Unknown' ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0])));

	const named = regions.length > LEGEND_ROWS * 2 ? LEGEND_ROWS * 2 - 1 : regions.length;
	const legendLines = Math.min(LEGEND_ROWS, Math.ceil((named + (regions.length > named ? 1 : 0)) / 2));
	const legendH = legendLines * 46;

	// by month: columns of dots, filled from the bottom
	const gap = 10;
	const colW = (width - 11 * gap) / 12;
	const perMonth = Array.from({ length: 12 }, () => 0);
	for (const t of list) perMonth[+t.date.slice(5, 7) - 1]++;
	const tallest = Math.max(1, ...perMonth);
	const heightA = BOTTOM - TOP - 50;
	const heightB = BOTTOM - TOP - legendH - 40;
	// each its own size, the largest that fits: the dots grow on their way to the mosaic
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
	const usedRows = Math.ceil(n / cols);
	const left = PAD + (width - Math.min(cols, n) * pitchB) / 2;
	// the mosaic and its legend, centred together
	const topB = TOP + Math.max(0, (BOTTOM - TOP - (usedRows * pitchB + 46 + legendH)) / 2);

	const order = new Map<YearTasting, number>();
	regions.flatMap(([, ts]) => ts).forEach((t, i) => order.set(t, i));

	const dots: Dot[] = list.map((t, i) => {
		const m = +t.date.slice(5, 7) - 1;
		const j = filled[m]++;
		const b = order.get(t)!;
		const region = t.region || 'Unknown';
		return {
			region,
			fill: regionColor(t.region) ?? FALLBACK_REGION,
			cork: t.color ? typeColor(t.color) : 'rgba(0,0,0,0.18)',
			date: t.date,
			ax: monthX(m) + (j % k) * pitch + pitch / 2,
			ay: baseA - Math.floor(j / k) * pitch - pitch / 2,
			bx: left + (b % cols) * pitchB + pitchB / 2,
			by: topB + Math.floor(b / cols) * pitchB + pitchB / 2,
			appear: APPEAR[0] + ((APPEAR[1] - APPEAR[0]) * i) / Math.max(1, n),
			move: MOVE_AT + (STAGGER * b) / Math.max(1, n)
		};
	});

	const shown = regions.slice(0, named);
	const rest = regions.slice(named);
	const restCount = rest.reduce((s, [, ts]) => s + ts.length, 0);
	return {
		year,
		count: n,
		regions: regions.filter(([name]) => name !== 'Unknown').length,
		rA: pitch * 0.42,
		rB: pitchB * 0.42,
		dots,
		months: MONTHS.map((label, m) => ({ x: monthX(m) + (k * pitch) / 2, label })),
		monthsY: baseA + 34,
		legend: shown.map(([name, ts]) => ({
			fill: name === 'Unknown' ? FALLBACK_REGION : (regionColor(name) ?? FALLBACK_REGION),
			name: name === 'Unknown' ? 'Region unknown' : regionLabel(name),
			count: ts.length,
			share: ts.length / Math.max(1, n)
		})),
		legendY: topB + usedRows * pitchB + 46,
		more: rest.length ? { regions: rest.length, count: restCount } : null
	};
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => (x >= 0.095 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1).replace(/\.0$/, '')}%`);
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

function palette(theme: Theme) {
	return theme === 'dark'
		? { bg: '#1f1c22', ink: '#f6f1ee', soft: 'rgba(246,241,238,0.62)', faint: 'rgba(246,241,238,0.14)' }
		: { bg: '#f7f4f2', ink: '#1b1716', soft: 'rgba(27,23,22,0.6)', faint: 'rgba(27,23,22,0.1)' };
}

function bottle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, cork: string) {
	ctx.beginPath();
	ctx.arc(x, y, r, 0, Math.PI * 2);
	ctx.fillStyle = fill;
	ctx.fill();
	if (r < 3) return;
	ctx.beginPath();
	ctx.arc(x, y, r * 0.36, 0, Math.PI * 2);
	ctx.fillStyle = cork;
	ctx.fill();
}

/** The picture at time t (seconds); past the end, the settled mosaic. */
export function draw(ctx: CanvasRenderingContext2D, L: YearLayout, t: number, theme: Theme) {
	const p = palette(theme);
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
	ctx.fillText('in wine', PAD + yw + 22, 168);

	// the running count and date, then the year's figures
	const shown = L.dots.filter((d) => d.appear <= t);
	const last = shown.at(-1);
	const phaseB = clamp((t - MOVE_AT) / 0.5);
	ctx.textAlign = 'right';
	ctx.font = `500 30px ${SANS}`;
	if (phaseB < 1 && last) {
		ctx.globalAlpha = 1 - phaseB;
		ctx.fillStyle = p.ink;
		ctx.fillText(`${shown.length} ${shown.length === 1 ? 'wine' : 'wines'}`, W - PAD, 122);
		ctx.fillStyle = p.soft;
		ctx.font = `400 26px ${SANS}`;
		ctx.fillText(dayFmt.format(new Date(`${last.date}T00:00:00Z`)), W - PAD, 162);
	}
	if (phaseB > 0) {
		ctx.globalAlpha = phaseB;
		ctx.fillStyle = p.ink;
		ctx.font = `500 30px ${SANS}`;
		ctx.fillText(`${L.count} ${L.count === 1 ? 'wine' : 'wines'}`, W - PAD, 122);
		ctx.fillStyle = p.soft;
		ctx.font = `400 26px ${SANS}`;
		ctx.fillText(`${L.regions} ${L.regions === 1 ? 'region' : 'regions'}`, W - PAD, 162);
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
		const r = L.rA + (L.rB - L.rA) * m;
		bottle(ctx, x, y, r * (a < 1 ? 0.4 + 0.6 * ease(a) + 0.15 * Math.sin(Math.PI * a) : 1), d.fill, d.cork);
	}

	// the legend, in two columns
	const lg = clamp((t - (SETTLED - 0.6)) / 0.8);
	if (lg > 0) {
		ctx.globalAlpha = lg;
		const colW = (W - 2 * PAD - 48) / 2;
		const rows = [...L.legend.map((l) => ({ ...l, more: false })),
			...(L.more ? [{ fill: 'transparent', name: `${L.more.regions} more regions`, count: L.more.count, share: L.more.count / Math.max(1, L.count), more: true }] : [])];
		const perCol = Math.ceil(rows.length / 2);
		rows.forEach((row, i) => {
			const x = PAD + Math.floor(i / perCol) * (colW + 48);
			const y = L.legendY + (i % perCol) * 46 + 12 * (1 - lg);
			if (row.more) {
				ctx.strokeStyle = p.soft;
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.arc(x + 12, y - 9, 10, 0, Math.PI * 2);
				ctx.stroke();
			} else bottle(ctx, x + 12, y - 9, 12, row.fill, p.bg);
			ctx.textAlign = 'left';
			ctx.fillStyle = p.ink;
			ctx.font = `500 25px ${SANS}`;
			const figures = `${row.count} · ${pct(row.share)}`;
			ctx.font = `400 23px ${SANS}`;
			const fw = ctx.measureText(figures).width;
			ctx.font = `500 25px ${SANS}`;
			let name = row.name;
			const room = colW - 40 - fw - 16;
			while (name.length > 3 && ctx.measureText(name).width > room) name = `${name.slice(0, -2).trimEnd()}…`;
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
