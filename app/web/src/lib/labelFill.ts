/** What fills a tile around a label of another shape (the Labels view): the label's own edges carried on to the
 * tile's. A plain edge gives its colour; one with more in it (a picture, two halves of different colours) is drawn
 * out, each point of it carrying on straight. Transparent corners (a cut or rounded label) take the plain colour. */

type Rgb = [number, number, number];

/** the label is read at this size: fine enough to tell its edge from a line drawn near it */
const N = 160;
const PLAIN = 0.75; // of an edge in one colour: plain
const NEAR = 24; // two colours this close are one, to the eye

const far = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const middle = (ns: number[]) => ns.sort((a, b) => a - b)[ns.length >> 1];
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;

/** The middle value of each channel */
const middleOf = (ps: Rgb[]): Rgb => [middle(ps.map((p) => p[0])), middle(ps.map((p) => p[1])), middle(ps.map((p) => p[2]))];

/** An edge without what's thin on it (a line, letters touching it): each point the middle of those around it */
export function smooth(points: Rgb[], reach = Math.round(points.length / 16)): Rgb[] {
	return points.map((_, i) => middleOf(points.slice(Math.max(0, i - reach), i + reach + 1)));
}

/** An edge's main colour, and how much of the edge is in it */
export function mainColor(points: (Rgb | null)[]): { color: Rgb; share: number } | null {
	const seen = points.filter((p) => p !== null);
	if (!seen.length) return null;
	let best: Rgb[] = [];
	for (const p of seen) {
		const near = seen.filter((q) => far(p, q) <= NEAR);
		if (near.length > best.length) best = near;
	}
	// the middle value of each channel: no text or line nearby tints it
	return { color: middleOf(best), share: best.length / seen.length };
}

const known = new Map<string, string>();

/** The CSS background of a tile (`ratio`: its width over its height) behind a loaded label fitted whole in it; none
 * when the label can't be read */
export function labelFill(img: HTMLImageElement, ratio: number): string | null {
	const { naturalWidth: w, naturalHeight: h, currentSrc } = img;
	if (!w || !h) return null;
	const key = `${currentSrc} ${ratio}`;
	const had = known.get(key);
	if (had) return had;
	let px: Uint8ClampedArray;
	try {
		const ctx = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d', { willReadFrequently: true })!;
		ctx.drawImage(img, 0, 0, N, N);
		px = ctx.getImageData(0, 0, N, N).data;
	} catch {
		return null;
	}
	const at = (x: number, y: number): Rgb | null => {
		const i = (y * N + x) * 4;
		return px[i + 3] < 250 ? null : [px[i], px[i + 1], px[i + 2]];
	};
	// a wide label leaves room above and below it, a tall one at its sides. Read just inside (the outermost line is often
	// a scan's own border), where the edge is plainest: not along a frame drawn close to it
	const wide = w / h > ratio;
	const line = (k: number) => Array.from({ length: N }, (_, i) => (wide ? at(i, k) : at(k, i)));
	const read = [[1, 2, 3], [N - 2, N - 3, N - 4]].map((ks) => {
		const lines = ks.map((k) => ({ points: line(k), main: mainColor(line(k)) }));
		return lines.reduce((a, b) => ((b.main?.share ?? 0) > (a.main?.share ?? 0) + 0.02 ? b : a));
	});
	const mains = read.map((e) => e.main);
	const plain = mains[0] ?? mains[1];
	if (!plain) return null;
	const layer = (i: 0 | 1) => {
		const main = mains[i] ?? plain;
		const stops =
			main.share >= PLAIN
				? [css(main.color), css(main.color)]
				: smooth(read[i].points.map((p) => p ?? main.color)).map((p, k) => `${css(p)} ${(((k + 0.5) / N) * 100).toFixed(1)}%`);
		const place = wide ? (i ? 'bottom / 100% 50.5%' : 'top / 100% 50.5%') : i ? 'right / 50.5% 100%' : 'left / 50.5% 100%';
		return `linear-gradient(${wide ? 'to right' : 'to bottom'}, ${stops.join(', ')}) ${place} no-repeat`;
	};
	const fill = `${layer(0)}, ${layer(1)}`;
	known.set(key, fill);
	return fill;
}
