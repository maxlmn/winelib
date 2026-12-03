/** Map shades by cru (the API's `cru`: 2 grand cru, 1 premier cru, 0 otherwise): one notch darker per level. */
const NOTCH = 0.12; // of HSL lightness

type Hsl = [number, number, number];

function toHsl(hex: string): Hsl | null {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) return null;
	const n = parseInt(m[1], 16);
	const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
	const max = Math.max(r, g, b), min = Math.min(r, g, b);
	let h = 0, s = 0;
	const l = (max + min) / 2;
	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
		h /= 6;
	}
	return [h, s, l];
}

function toHex([h, s, l]: Hsl): string {
	const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;
	const channel = (t: number) => {
		t = (t + 1) % 1;
		const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
		return Math.round(v * 255).toString(16).padStart(2, '0');
	};
	return `#${channel(h + 1 / 3)}${channel(h)}${channel(h - 1 / 3)}`;
}

export function darken(hex: string, notches: number): string {
	const hsl = toHsl(hex);
	if (!hsl || !notches) return hex;
	return toHex([hsl[0], hsl[1], Math.max(0, hsl[2] - NOTCH * notches)]);
}

export const cruShade = (hex: string, cru: number | undefined | null) => darken(hex, cru ?? 0);

/** A cru's name without its village and rank, where a badge and the village say them: "Aux Fourneaux" for
 * "Savigny-lès-Beaune Premier Cru Aux Fourneaux"; the name itself when nothing follows the rank (crus.py short_name) */
export function shortName(name: string): string {
	const m = /\b(?:premier|grand|1er) cru\s+(\S.*)$/i.exec(name);
	return m ? m[1] : name;
}

/** A cadastre lieu-dit a vineyard lies in (the API's lieux_dits.containing): its facts and the share of the vineyard */
export type LieuIn = LieuCru & { ref: string; name: string; village: string | null; aocs: string[]; vines: number | null; share: number };

/** "En l'Ormeau 50%", "Chambertin" (a share up to the next 5%, none when it's whole) */
export const lieuShare = (l: LieuIn) => {
	const pct = Math.ceil(Math.round(l.share * 100) / 5) * 5;
	return pct >= 100 ? l.name : `${l.name} ${pct}%`;
};

/** A lieu-dit's cru (the API's crus.lieu_cru): the grand or premier cru it lies in, or the share of it that does */
export type LieuCru = { cru?: 1 | 2 | null; cru_name?: string | null; cru_share?: number | null };

/** "In Les Caillerets", "In Chambertin", "90% in Les Vergelesses" (the cru's badge beside it says the rank); null
 * for none. The share up to the next 5% (the cadastre's and INAO's lines don't quite agree: a
 * lieu-dit wholly inside measures 97-99%, which is 100%: no figure) */
/** Whether a lieu-dit is only partly in its cru (the share, up to the next 5%, under 100%) */
export const lieuPartial = (l: LieuCru) => !!l.cru && Math.ceil(Math.round((l.cru_share ?? 1) * 100) / 5) * 5 < 100;

export function lieuCru(l: LieuCru): string | null {
	if (!l.cru || !l.cru_name) return null;
	const name = shortName(l.cru_name);
	const pct = Math.ceil(Math.round((l.cru_share ?? 1) * 100) / 5) * 5;
	return pct >= 100 ? `In ${name}` : `${pct}% in ${name}`;
}
