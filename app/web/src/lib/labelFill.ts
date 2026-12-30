/** What goes around and over a label in its tile (the Labels view), read from the label itself: the colour that carries
 * its background on to the tile's edges, and the corner where its bottles hide the least of it.
 *
 * The colour is the main one of a band along the edge, deep enough to see past a frame, a scan's border or a shadow. An
 * edge in two or three flat parts (a black half, a white half) keeps them; a picture running to the edge isn't drawn
 * out: the tile takes the label's paper. */

type Rgb = [number, number, number];
type Px = Rgb | null; // null: transparent (a cut or rounded label's corners)

/** the label is read at this size, whatever its shape: quick, even for a detailed drawing */
const N = 160;
const BAND = Math.round(N * 0.1);
const NEAR = 24; // two colours this close are one, to the eye

const far = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;
const middle = (ns: number[]) => ns.sort((a, b) => a - b)[ns.length >> 1];
/** The middle value of each channel */
const middleOf = (ps: Rgb[]): Rgb => [middle(ps.map((p) => p[0])), middle(ps.map((p) => p[1])), middle(ps.map((p) => p[2]))];

/** The main colour of some points, and the share of them in it */
export function mainColor(points: Px[]): { color: Rgb; share: number } | null {
	const seen = points.filter((p) => p !== null);
	if (!seen.length) return null;
	// the fullest box of a coarse grid of colours, then what's close to its middle
	const boxes = new Map<number, Rgb[]>();
	for (const p of seen) {
		const key = ((p[0] >> 4) << 8) | ((p[1] >> 4) << 4) | (p[2] >> 4);
		const box = boxes.get(key);
		if (box) box.push(p);
		else boxes.set(key, [p]);
	}
	const fullest = middleOf([...boxes.values()].reduce((a, b) => (b.length > a.length ? b : a)));
	const near = seen.filter((p) => far(p, fullest) <= NEAR);
	return { color: middleOf(near), share: near.length / seen.length };
}

/** A band along an edge (its lines, from the outside in) as two or three flat parts, or null when it isn't: one colour
 * all along, or a picture */
export function flatParts(band: Px[][]): { color: Rgb; from: number; to: number }[] | null {
	const n = band[0].length;
	const least = n * 0.12;
	const across = band[0].map((_, i) => mainColor(band.map((line) => line[i]))?.color ?? null);
	const parts: { color: Rgb; from: number; to: number }[] = [];
	for (let i = 0; i < n; i++) {
		const p = across[i];
		const last = parts.at(-1);
		if (!p || (last && far(p, last.color) <= NEAR * 2)) continue;
		// another colour from here on, or only something thin (a line, a letter)?
		const ahead = across.slice(i, i + Math.ceil(least)).filter((q) => q !== null);
		if (ahead.length < least * 0.8 || ahead.filter((q) => far(p, q) <= NEAR).length < ahead.length * 0.8) continue;
		if (last) last.to = i;
		parts.push({ color: p, from: last ? i : 0, to: n });
	}
	if (parts.length < 2 || parts.length > 3) return null;
	for (const part of parts) {
		const main = mainColor(band.flatMap((line) => line.slice(part.from, part.to)));
		if (!main || main.share < 0.8) return null;
		part.color = main.color;
	}
	return parts;
}

/** The one shade of a picture's edge (a dark sky), or null when it has several */
function shade(points: Px[]): { color: Rgb } | null {
	const seen = points.filter((p) => p !== null);
	if (!seen.length) return null;
	const color = middleOf(seen);
	return seen.filter((p) => far(p, color) <= NEAR * 2.5).length >= seen.length * 0.8 ? { color } : null;
}

/** The colour around a label drawn with its corners cut (an octagon on white), or null: the four alike and plain */
function cutCorners(at: (x: number, y: number) => Px): { color: Rgb } | null {
	const size = Math.round(N * 0.08);
	const mains = [false, true].flatMap((right) =>
		[false, true].map((low) => {
			const points: Px[] = [];
			for (let y = 1; y < size; y++) for (let x = 1; x < size - y; x++) points.push(at(right ? N - 1 - x : x, low ? N - 1 - y : y));
			return points.includes(null) ? null : mainColor(points);
		})
	);
	const [first] = mains;
	return first && mains.every((m) => m && m.share >= 0.9 && far(m.color, first.color) <= NEAR) ? first : null;
}

export interface Fill {
	/** the tile's CSS background, behind the label */
	background: string;
	/** where the bottles go */
	corner: Corner;
}
export type Corner = 'top right' | 'top left' | 'bottom right' | 'bottom left';
const CORNERS: Corner[] = ['top right', 'top left', 'bottom right', 'bottom left'];

/** The share of a part of the label with something drawn, in small patches: thin letters count for the room they take */
function drawn(lines: Px[][]): number {
	const main = mainColor(lines.flat());
	if (!main) return 0;
	const side = 5;
	let patches = 0;
	let busy = 0;
	for (let y = 0; y < lines.length; y += side)
		for (let x = 0; x < lines[0].length; x += side) {
			patches++;
			if (lines.slice(y, y + side).some((line) => line.slice(x, x + side).some((p) => p && far(p, main.color) > NEAR * 1.5))) busy++;
		}
	return busy / patches;
}

const known = new Map<string, Fill>();

/** For a loaded label fitted whole in a tile (`ratio`: its width over its height); `over`: the share of the tile's width
 * and height its bottles take in a corner. None when the label can't be read */
export function labelFill(img: HTMLImageElement, ratio: number, over: { width: number; height: number }): Fill | null {
	const { naturalWidth: w, naturalHeight: h, currentSrc } = img;
	if (!w || !h) return null;
	const key = `${currentSrc} ${ratio} ${over.width} ${over.height}`;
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
	const at = (x: number, y: number): Px => {
		const i = (y * N + x) * 4;
		return px[i + 3] < 250 ? null : [px[i], px[i + 1], px[i + 2]];
	};

	// a wide label leaves room above and below it, a tall one at its sides
	const wide = w / h > ratio;
	const band = (end: boolean) =>
		Array.from({ length: BAND }, (_, k) => {
			const line = end ? N - 2 - k : 1 + k;
			return Array.from({ length: N }, (_, i) => (wide ? at(i, line) : at(line, i)));
		});
	const bands = [band(false), band(true)];
	const parts = bands.map(flatParts);
	const mains = bands.map((b) => mainColor(b.flat()));
	const plainest = mains.reduce((a, b) => ((b?.share ?? 0) > (a?.share ?? 0) ? b : a));
	if (!plainest) return null;
	const cut = cutCorners(at);
	const layer = (i: 0 | 1) => {
		// a picture along this edge: its shade when it's all about one, else the other edge's colour, plainer
		const main = cut ?? (mains[i] && mains[i].share >= 0.4 ? mains[i] : (shade(bands[i].flat()) ?? plainest));
		const stops = parts[i]
			? parts[i].map((p) => `${css(p.color)} ${((p.from / N) * 100).toFixed(1)}% ${((p.to / N) * 100).toFixed(1)}%`)
			: [css(main.color), css(main.color)];
		const place = wide ? (i ? 'bottom / 100% 50.5%' : 'top / 100% 50.5%') : i ? 'right / 50.5% 100%' : 'left / 50.5% 100%';
		return `linear-gradient(${wide ? 'to right' : 'to bottom'}, ${stops.join(', ')}) ${place} no-repeat`;
	};

	// the bottles: top right, unless they'd be over something there and another corner is clearly emptier
	const room = wide ? (1 - ratio / (w / h)) / 2 : (1 - w / h / ratio) / 2; // each side of the label, as a share of the tile
	const under = (corner: Corner) => {
		const span = (share: number, end: boolean, spare: number) => {
			const [from, to] = [0, share].map((s) => (s - spare) / (1 - 2 * spare)).map((s) => Math.round(Math.min(1, Math.max(0, s)) * N));
			return end ? [N - to, N - from] : [from, to];
		};
		const [x0, x1] = span(over.width, corner.endsWith('right'), wide ? 0 : room);
		const [y0, y1] = span(over.height, corner.startsWith('bottom'), wide ? room : 0);
		return drawn(Array.from({ length: y1 - y0 }, (_, y) => Array.from({ length: x1 - x0 }, (_, x) => at(x0 + x, y0 + y))));
	};
	const hidden = CORNERS.map((corner) => ({ corner, much: under(corner) }));
	const emptiest = hidden.reduce((a, b) => (b.much < a.much - 0.03 ? b : a));
	const corner = hidden[0].much > 0.04 && emptiest.much < hidden[0].much * 0.6 ? emptiest.corner : hidden[0].corner;

	const fill = { background: `${layer(0)}, ${layer(1)}`, corner };
	known.set(key, fill);
	return fill;
}
