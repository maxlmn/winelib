// WineLib's mark, the "poured pin" (a geometric map pin half filled with wine), and every file drawn from it, so they
// can't drift apart: the app's favicon and install icons (static/), the website's logos, favicon and touch icon
// (../../site/). The sidebar's mark is the same drawing in lib/components/Logo.svelte.
//   node scripts/brand.mjs        (after changing the drawing or the colours: then commit what it wrote)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(web, '..', '..', 'site');

// Two colours: the glass's empty top (rosé) and the wine. The thin gap between them is left transparent, so it is the
// ground's colour. A light and a dark pair: the wine on a light ground is too dark to read on a dark one.
const LIGHT = { top: '#f4d3da', wine: '#7b1e3a' };
const DARK = { top: '#f2c6cf', wine: '#c23b63' };
const TILE = '#1f1c22'; // the install icons' ground: the dark theme's surface (app.html's dark theme-color)

// On a 64 grid: a circle (centre 32,25, radius 19) with tangents to a point at 32,60, cut at the wine's surface.
// TOP is the circle above y 24.4, WINE the pin below y 26.
export const TOP = 'M13.01 24.4A19 19 0 0 1 50.99 24.4Z';
export const WINE = 'M13.03 26H50.97A19 19 0 0 1 47.95 35.32L32 60 16.05 35.32A19 19 0 0 1 13.03 26Z';

const mark = ({ top, wine }) => `<path class="top" d="${TOP}" fill="${top}"/><path class="wine" d="${WINE}" fill="${wine}"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>\n`;

// The favicon follows the system's light or dark mode (a browser tab's ground follows it)
const favicon = svg(
	`<style>@media (prefers-color-scheme: dark){.top{fill:${DARK.top}}.wine{fill:${DARK.wine}}}</style>` + mark(LIGHT)
);
writeFileSync(join(web, 'static', 'favicon.svg'), favicon);
writeFileSync(join(site, 'public', 'favicon.svg'), favicon);
// The website's logo, beside its name: one for each of its themes (astro.config.mjs)
mkdirSync(join(site, 'src', 'assets'), { recursive: true });
writeFileSync(join(site, 'src', 'assets', 'logo-light.svg'), svg(mark(LIGHT)));
writeFileSync(join(site, 'src', 'assets', 'logo-dark.svg'), svg(mark(DARK)));

// Install icons: the dark mark on a dark tile. A maskable icon keeps the mark inside the middle 80% (the safe zone a
// phone's mask may crop to); the others fill more of the tile. The mark sits a little low on its 64 grid (it runs
// from 6 to 60): nudged up to centre it.
const tile = (scale) => {
	const t = (64 - 64 * scale) / 2;
	return svg(`<rect width="64" height="64" fill="${TILE}"/><g transform="translate(${t} ${t - 1 * scale}) scale(${scale})">${mark(DARK)}</g>`);
};
const PNGS = [
	[join(web, 'static', 'icon-192.png'), 192, tile(0.72)],
	[join(web, 'static', 'icon-512.png'), 512, tile(0.72)],
	[join(web, 'static', 'icon-maskable-512.png'), 512, tile(0.56)],
	[join(web, 'static', 'apple-touch-icon.png'), 180, tile(0.68)],
	[join(site, 'public', 'apple-touch-icon.png'), 180, tile(0.68)]
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); // CHROMIUM_PATH: a browser of your own
const page = await browser.newPage();
for (const [path, size, body] of PNGS) {
	await page.setViewportSize({ width: size, height: size });
	await page.setContent(`<html><body style="margin:0">${body.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
	await page.screenshot({ path, omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log(`favicon.svg, the website's logos and ${PNGS.length} icons written`);
