/** Smoke tests: the pages load without errors, and the clicks go where the app says they do (see e2e/setup.ts for
 * the cellar they run on). */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { year } from './setup.ts';

const ids = () => JSON.parse(readFileSync('e2e/.data/ids.json', 'utf-8'));

/** The page's errors (uncaught, or logged as errors), the map's tiles aside: CI may not reach them */
function errorsOf(page: Page) {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error' && !/tiles|openfreemap|arcgis|ign\.fr|Failed to load resource|WebGL/i.test(m.text())) errors.push(m.text());
	});
	return errors;
}

test('the main pages load without errors', async ({ page }) => {
	const errors = errorsOf(page);
	for (const path of ['/', '/cellar', '/tastings', '/lists', '/map', '/settings']) {
		await page.goto(path);
		await expect(page.locator('main')).toBeVisible();
	}
	expect(errors).toEqual([]);
});

test("the home page's dice opens one of your wines", async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Random' }).click();
	await expect(page).toHaveURL(/\/wines\/\d+$/);
	await expect(page.locator('main h1')).toBeVisible();
});

test("a wine's map: its legend shows and hides each shape, its names zoom", async ({ page }) => {
	const errors = errorsOf(page);
	await page.goto(`/wines/${ids().wine}`);
	const legend = page.locator('.keys .key');
	await expect(legend).toHaveCount(2); // its appellation and its vineyard
	const swatch = legend.first().locator('button.sw');
	await expect(swatch).toHaveAttribute('aria-pressed', 'true');
	await swatch.click();
	await expect(swatch).toHaveAttribute('aria-pressed', 'false');
	await expect(legend.first()).toHaveClass(/hidden/);
	await swatch.click();
	await expect(swatch).toHaveAttribute('aria-pressed', 'true');
	await legend.first().locator('button.name').click();
	await expect(legend.first()).toHaveClass(/\bon\b/); // zoomed to
	expect(errors).toEqual([]);
});

test("a region's map draws your appellations and vineyards, not only its top list's", async ({ page }) => {
	const errors = errorsOf(page);
	await page.goto('/regions/Loire');
	const legend = page.locator('.keys .key');
	await expect(legend.filter({ hasText: 'Saumur-Champigny' })).toHaveCount(1);
	await expect(legend.filter({ hasText: 'Le Bourg' })).toHaveCount(1); // the vineyard you hold
	expect(errors).toEqual([]);
});

test('a wine without an outline keeps its page as it is', async ({ page }) => {
	await page.goto(`/wines/${ids().plainWine}`);
	// "No boundary data…", or "No map outlines installed yet" where none are (CI)
	await expect(page.locator('.empty').filter({ hasText: /No boundary data|No map outlines/ })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.classList.contains('map-full'))).toBe(false);
});

test("a tasting without a note opens from its pencil (Add a note); the page says it's a tasting", async ({ page }) => {
	await page.goto(`/wines/${ids().wine}`);
	await page.getByRole('tab', { name: /History/ }).click();
	const note = page.locator('a.add-note').first();
	await expect(note).toHaveAttribute('title', 'Add a note');
	await note.click();
	await expect(page).toHaveURL(new RegExp(`/tastings/${ids().tasting}$`));
	await expect(page.locator('.kind').first()).toHaveText(/Tasting/i);
});

test("the Tasting Notes page's pencil opens the last evening, its notes written in place", async ({ page }) => {
	await page.goto('/tastings');
	await page.getByRole('link', { name: "Write the last evening's notes" }).click();
	await expect(page).toHaveURL(/\/tastings\/\d+$/);
	// a note shows as text: "Add a note" opens the box, left it's text again
	await page.getByRole('button', { name: /^Add a note on / }).first().click();
	const box = page.getByRole('textbox', { name: /^Note on / });
	await expect(box).toBeFocused();
	await box.fill('Saline, long.');
	await box.blur();
	await expect(page.locator('blockquote', { hasText: 'Saline, long.' })).toBeVisible();
	await expect(box).toHaveCount(0);
	await page.reload();
	await expect(page.getByText('Saline, long.')).toBeVisible();
});

test('the Tasting Notes page shows the latest tastings first, then the whole journal', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	let whole: { tastings: { id: number; date: string; location: string }[] };
	await page.route(/\/api\/tastings(\?latest=\d+)?$/, async (route) => {
		const first = route.request().url().includes('latest=');
		if (!whole) {
			whole = await (await page.request.get('/api/tastings')).json();
			whole.tastings.push({ ...whole.tastings[0], id: 99999, date: '2020-01-01', location: 'Elsewhere' }); // an older one
		}
		if (!first) await held;
		const last = whole.tastings[0].date;
		await route.fulfill({ json: first ? { ...whole, tastings: whole.tastings.filter((t) => t.date === last), partial: true } : whole });
	});
	await page.goto('/tastings?period=all');
	await expect(page.getByText('Loading older notes…')).toBeVisible();
	await expect(page.locator('.stat-tile b').first()).toHaveText('…');
	const cards = await page.locator('.body article').count();
	expect(cards).toBeGreaterThan(0);
	release();
	await expect(page.locator('.stat-tile b').first()).toHaveText(String(whole!.tastings.length));
	expect(await page.locator('.body article').count()).toBeGreaterThan(cards);
	await expect(page.getByRole('button', { name: /Export/ })).toBeEnabled();
});

test('a tasting without a date comes last in all time, as Undated, in every view', async ({ page }) => {
	const errors = errorsOf(page);
	await page.route(/\/api\/tastings(\?latest=\d+)?$/, async (route) => {
		const journal = await (await page.request.get('/api/tastings')).json();
		// (between two with one, as a database may give it)
		const [first] = journal.tastings;
		journal.tastings = [first, { ...first, id: 99998, date: null }, { ...first, id: 99999, date: '2020-01-01' }];
		await route.fulfill({ json: journal });
	});
	await page.goto('/tastings?period=all');
	await expect(page.locator('.body article .date').last()).toHaveText('Undated');
	await expect(page.locator('.body article')).toHaveCount(3);
	for (const view of ['list', 'map', 'trends']) {
		await page.goto(`/tastings?period=all&view=${view}`);
		await expect(page.locator('main')).toBeVisible();
		await expect(page.locator('.stat-tile b').first()).toHaveText('3');
	}
	expect(errors).toEqual([]);
});

test('a grape filter leaves out the restaurant visits without wine', async ({ page }) => {
	const visit = await (await page.request.post('/api/visits', { data: { date: `${year}-08-01`, place: { name: 'Sans Vin', type: 'Restaurant' } } })).json();
	await page.route(/\/api\/tastings(\?latest=\d+)?$/, async (route) => {
		const journal = await (await page.request.get('/api/tastings')).json();
		journal.tastings[0].grapes = ['Cabernet Franc'];
		await route.fulfill({ json: journal });
	});
	await page.goto('/tastings');
	await expect(page.locator('.body article', { hasText: 'Sans Vin' })).toBeVisible();
	await page.goto('/tastings?grape=Cabernet+Franc');
	await expect(page.locator('.body article')).toHaveCount(1);
	await expect(page.locator('.body article', { hasText: 'Sans Vin' })).toHaveCount(0);
	await page.request.delete(`/api/visits/${visit.id}`);
});

test('What should I open: the ready wines whose window closes soonest first', async ({ page }) => {
	const bottles: number[] = [];
	// (added in another order than their windows')
	for (const years of [9, 1, 14, 5, 2]) {
		const r = await page.request.post('/api/bottles', {
			data: {
				wine: { producer: { name: 'Domaine Fenêtre' }, cuvee: `Plus ${years}`, vintage: '2015', type: 'White', drink_window_start: year - 2, drink_window_end: year + years },
				qty: 1, location: 'R1'
			}
		});
		expect(r.ok()).toBeTruthy();
		bottles.push((await r.json()).id);
	}
	await page.goto('/');
	const card = page.locator('section.open');
	for (const years of [1, 2, 5, 9, 14]) {
		await expect(card.locator('li a').first()).toHaveText(new RegExp(`Plus ${years}$`));
		await card.getByRole('button', { name: /Another/ }).click();
	}
	for (const b of bottles) await page.request.delete(`/api/bottles/${b}`);
});

test("an evening at a place has its own note (the menu), shown on its card in the journal", async ({ page }) => {
	const r = await page.request.post('/api/tastings', {
		data: { source: 'other', wine: ids().plainWine, date: `${year}-09-12`, place: { name: 'Chez Odette', type: 'Restaurant' } }
	});
	expect(r.ok()).toBeTruthy();
	await page.goto(`/tastings/${(await r.json()).id}`);
	await page.getByRole('button', { name: /The menu, who came/ }).click();
	const evening = page.getByRole('textbox', { name: "The evening's note" });
	// written in Markdown, shown as such (the journal's card: its plain text)
	await evening.fill(['## Menu', '- Lamb, then **cheese**.', '<b>raw</b>'].join(String.fromCharCode(10)));
	await evening.blur();
	const shown = page.locator('blockquote', { hasText: 'Lamb, then cheese.' });
	await expect(shown).toBeVisible();
	await expect(shown.locator('h2')).toHaveText('Menu');
	await expect(shown.locator('li strong')).toHaveText('cheese');
	await expect(shown.locator('b')).toHaveCount(0);
	await page.reload();
	await expect(page.locator('blockquote li', { hasText: 'Lamb, then cheese.' })).toBeVisible();
	await page.goto('/tastings');
	await expect(page.getByRole('link', { name: /^Menu · Lamb, then cheese\. · <b>raw<\/b>$/ })).toBeVisible();
});

test("deleting a tasting of a cellar bottle offers to put it back, ticked when it took one out", async ({ page }) => {
	await page.goto(`/tastings/${ids().tasting}/edit`);
	await page.getByRole('button', { name: 'Delete' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('checkbox', { name: /Put the bottle back in the cellar/ })).toBeChecked();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();
});

test("a tasting card's date opens the occasion in the journal", async ({ page }) => {
	await page.goto(`/wines/${ids().wine}`);
	await page.getByRole('tab', { name: /History/ }).click();
	await page.locator('a.date').first().click();
	await expect(page).toHaveURL(new RegExp(`/tastings[?].*from=${year}-10-01.*to=${year}-10-01`));
	await expect(page.getByText('Le Bourg').first()).toBeVisible();
});

test("the cellar's wine label opens the bottle", async ({ page }) => {
	await page.goto('/cellar?view=list');
	await page.getByRole('link', { name: 'Le Bourg' }).first().click();
	// the bottle: a card on its wine's page (the old /bottles/N address goes there); its line marked in the Cellar tab
	await expect(page).toHaveURL(new RegExp(`/wines/[0-9]+[?]bottle=${ids().bottle}$`));
	await expect(page.locator('section.bottle .line1')).toContainText(/bottles? · In R1/);
	await page.getByRole('tab', { name: /Cellar/ }).click();
	await expect(page.locator('li.current')).toContainText('this bottle');
});

test("the cellar's labels as a contact sheet: a frame a wine, the others listed at the end", async ({ page }) => {
	const errors = errorsOf(page);
	const { wine } = ids();
	const label = `/api/wines/${wine}/label`;
	// tall, wide or square, a label is shown whole in its frame: here, one with a thin border and something top right
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#c9a"/><rect x=".5" y=".5" width="89" height="59" fill="none" stroke="#222"/><rect x="72" y="4" width="14" height="14" fill="#222"/></svg>';
	expect((await page.request.put(label, { headers: { 'content-type': 'image/svg+xml' }, data: svg })).ok()).toBe(true);
	await page.goto('/cellar?view=list');
	await page.getByRole('button', { name: 'Labels', exact: true }).click();
	await expect(page).toHaveURL(/view=labels/);
	const reds = page.getByRole('region', { name: 'Red' });
	const frame = reds.getByRole('link', { name: /Clos Rougeard/ });
	await expect(frame).toHaveCount(1);
	await expect.poll(() => frame.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
	// the wide label's background carried on above and below it, not its border
	await expect.poll(() => frame.locator('.frame').evaluate((f) => getComputedStyle(f).backgroundImage)).toContain('rgb(204, 153, 170)');
	// its bottles where they hide nothing
	await expect(frame).toHaveAttribute('data-corner', /top left|bottom/);
	const [box, ends] = [(await frame.boundingBox())!, (await frame.locator('.ends').boundingBox())!];
	expect(ends.x + ends.width < box.x + box.width / 2 || ends.y > box.y + box.height / 2).toBe(true);
	// an end per bottle, or past three, one with their number
	const { qty } = await (await page.request.get('/api/cellar')).json().then((c) => ({ qty: c.bottles.filter((b: { wine_id: number }) => b.wine_id === wine).reduce((n: number, b: { qty: number }) => n + b.qty, 0) }));
	await expect(frame.locator('.ends > .end')).toHaveCount(qty);
	await page.request.post('/api/bottles', { data: { wine, qty: 6, location: 'R1' } }).then(async (r) => {
		await page.reload();
		await expect(frame.locator('.ends > .end')).toHaveCount(1);
		await expect(frame.locator('.count')).toHaveText(String(qty + 6));
		expect((await page.request.delete(`/api/bottles/${(await r.json()).id}`)).ok()).toBe(true);
	});
	const without = page.getByRole('region', { name: 'Without a label' });
	await expect(without.getByRole('link', { name: /Domaine Sans Carte/ })).toBeVisible();
	await expect(without.getByRole('link', { name: /Clos Rougeard/ })).toHaveCount(0);
	await frame.click();
	await expect(page).toHaveURL(new RegExp(`/wines/${wine}$`));
	expect(errors).toEqual([]);
	expect((await page.request.delete(label)).ok()).toBe(true);
});

test("a case split: some of its bottles moved to another place, then back", async ({ page }) => {
	const { bottle, wine } = await (await page.request.post('/api/bottles', { data: { wine: ids().wine, qty: 6, location: 'Split A', price: 31 } })).json().then((r) => ({ bottle: r.id, wine: r.wine_id }));
	const card = page.locator('section.bottle');
	const move = async (qty: string, to: string) => {
		await card.getByRole('button', { name: 'More actions' }).click();
		await card.getByRole('menuitem', { name: /Move some to another place/ }).click();
		await card.getByLabel('How many').fill(qty);
		await card.getByLabel('To', { exact: true }).fill(to);
		await card.getByRole('button', { name: /^Move \d bottle/ }).click();
	};
	await page.goto(`/wines/${wine}?bottle=${bottle}`);
	await move('2', 'Split B');
	await expect(card.locator('.line1')).toContainText('4 bottles · In Split A');
	await card.getByRole('status').getByRole('link', { name: 'Split B' }).click();
	await expect(card.locator('.line1')).toContainText('2 bottles · In Split B');
	await expect(card.getByRole('status')).toHaveCount(0);
	// all of them back: that line is gone, the page on the whole case
	await move('2', 'Split A');
	await expect(page).toHaveURL(new RegExp(`/wines/${wine}[?]bottle=${bottle}$`));
	await expect(card.locator('.line1')).toContainText('6 bottles · In Split A');
	await page.request.delete(`/api/bottles/${bottle}`);
});

test('Fill from text fills the new-bottle form', async ({ page }) => {
	await page.goto('/bottles/new');
	await page.getByRole('button', { name: /Fill from text/ }).click();
	await page.locator('#b-text').fill(
		"Vous remportez l'enchère du lot de la vente du 29/10/2026 (iDealwine) : 2 Bouteilles Clos Rougeard Le Bourg Rouge 2019\nPrix d'adjudication : 680,00 €"
	);
	await page.getByRole('button', { name: 'Fill', exact: true }).click();
	await expect(page.locator('.fill .found')).toContainText('a new vintage of a cuvée you have');
	await expect(page.locator('#b-qty')).toHaveValue('2');
	await expect(page.locator('#b-vendor')).toHaveValue('Idealwine');
	await expect(page.locator('#b-date')).toHaveValue('2026-10-29');
	await expect(page.locator('#b-price')).toHaveValue('340'); // the lot's 680 for 2 bottles
});

// Claude isn't called: the options say a key is set, and the server's reading is the test's
test('Fill from photos sends the labels shrunk to JPEG and fills the new-bottle form', async ({ page }) => {
	await page.route('**/api/lookups/options', async (route) => {
		const r = await route.fetch();
		await route.fulfill({ response: r, json: { ...(await r.json()), label_photos: true } });
	});
	let sent: { side: string; media_type: string; data: string }[] = [];
	await page.route('**/api/lookups/from-photos', (route) => {
		sent = route.request().postDataJSON().photos;
		return route.fulfill({
			json: {
				line: 'Maison Photo Blanc de Blancs 2015', producer: { id: null, name: 'Maison Photo' }, cuvee: 'Blanc de Blancs',
				vintage: '2015', type: 'Bubbles', size: null, appellation: null, region: null, wine_id: null, like_id: null,
				qty: null, price: null, currency: null, price_total: null, purchase_date: null, vendor: null,
				disgorgement_date: 'Mar 2024', not_read: ['size'], note: 'Vintage read from the neck label'
			}
		});
	});
	await page.goto('/bottles/new');
	await page.getByRole('button', { name: /Fill from photos/ }).click();
	// a 2×2 PNG for each label
	const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAwMDAwMDAAAANAAEUY7mBAAAAAElFTkSuQmCC', 'base64');
	await page.getByLabel('Photo of the back label').locator('input').setInputFiles({ name: 'back.png', mimeType: 'image/png', buffer: png });
	await page.getByLabel('Photo of the front label').locator('input').setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: png });
	await expect(page.locator('.shot img')).toHaveCount(2);
	await page.getByRole('button', { name: 'Fill', exact: true }).click();
	await expect(page.locator('.fill .found')).toContainText('a new wine');
	await expect(page.locator('.fill .found')).toContainText('Not read: size. Vintage read from the neck label');
	expect(sent.map((p) => [p.side, p.media_type])).toEqual([['front', 'image/jpeg'], ['back', 'image/jpeg']]);
	expect(Buffer.from(sent[0].data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8])); // a JPEG
	await expect(page.locator('#b-new-vintage')).toHaveValue('2015');
	await expect(page.locator('#b-new-cuvee')).toHaveValue('Blanc de Blancs');
	await expect(page.getByLabel('Disgorgement date')).toHaveValue('Mar 2024');
});

test('a phone: no page wider than the screen', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	for (const path of ['/', `/wines/${ids().wine}`, '/cellar', '/tastings']) {
		await page.goto(path);
		await expect(page.locator('main')).toBeVisible();
		const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		expect(wide, path).toBeLessThanOrEqual(1);
	}
	// the cellar's tables, their totals wider than the screen (more of them, longer figures): they scroll on their own line
	await page.goto('/cellar?view=labels');
	const tiles = page.locator('.stat-tiles');
	await tiles.evaluate((row) => row.append(row.lastElementChild!.cloneNode(true), row.lastElementChild!.cloneNode(true)));
	expect(await tiles.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test('Settings › Needs attention opens its check in Maintenance, the preview run', async ({ page }) => {
	await page.goto('/settings');
	await page.getByRole('tab', { name: /Needs attention/ }).click();
	// the preview started once: not again each time the job ends and the tasks reload
	let starts = 0;
	page.on('request', (r) => {
		if (r.method() === 'POST' && r.url().endsWith('/api/maintenance/duplicates')) starts++;
	});
	const panel = page.getByRole('region', { name: 'Needs attention' });
	await expect(panel).toContainText('1 wine entered twice');
	await panel.getByRole('link', { name: /entered twice/ }).click();
	await expect(page).toHaveURL(/\/settings\?tab=maintenance&task=duplicates/);
	await expect(page.getByRole('tab', { name: 'Maintenance' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByText('1 wine entered more than once').first()).toBeVisible({ timeout: 15_000 });
	await page.waitForTimeout(3000);
	expect(starts).toBe(1);
});

test("a wine's menu sets its drinking window", async ({ page }) => {
	await page.goto(`/wines/${ids().plainWine}`);
	await page.locator('header.head .action-menu > button').click();
	await page.getByRole('menuitem', { name: /drinking window/ }).click();
	await page.getByLabel('From').fill('2026');
	await page.getByLabel('To').fill('2035');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.locator('header.head .about')).toContainText('Drink 2026–2035');
});

test("a sparkling wine's disgorgement: its year after the vintage, the date in its tooltip; set in its form, a new vintage's too", async ({ page }) => {
	const disg = page.locator('header.head .disg');
	await page.goto(`/wines/${ids().nv}`);
	await expect(page.locator('header.head .vintage')).toHaveText('NV');
	await expect(disg).toHaveText('Disg. 23');
	await page.goto(`/wines/${ids().rose}`);
	await expect(disg).toHaveText('Disg. 24');
	await expect(disg).toHaveAttribute('title', 'Disgorged Oct 2024');
	await page.goto(`/wines/${ids().rose}/edit`);
	await page.getByLabel('Disgorgement date').fill('Jan 2025');
	await page.getByRole('button', { name: 'Save wine' }).click();
	await expect(disg).toHaveText('Disg. 25');
	// adding a bottle of another vintage of it: its form asks for the new one's disgorgement
	await page.goto(`/bottles/new?wine_id=${ids().rose}`);
	await page.getByRole('button', { name: /New vintage/ }).click();
	await expect(page.getByLabel('Disgorgement date')).toHaveValue('');
});

test("a new Champagne starts sparkling, so its form asks for the disgorgement; a date typed is never lost", async ({ page }) => {
	const disg = page.getByLabel('Disgorgement date');
	const type = (name: string) => page.locator(`input[type=radio][value="${name}"]`);
	const pick = async (label: string, text: string) => {
		await page.getByRole('combobox', { name: label, exact: true }).fill(text);
		await page.locator('ul[role=listbox] li', { hasText: text }).first().click();
	};
	await page.goto('/wines/new');
	await expect(type('Red')).toBeChecked();
	await expect(disg).toBeHidden();
	await pick('Appellation', 'Champagne');
	await expect(type('Bubbles')).toBeChecked();
	await expect(disg).toBeVisible();
	// a still wine of the region
	await pick('Appellation', 'Coteaux Champenois');
	await expect(type('Red')).toBeChecked();
	await expect(disg).toBeHidden();
	// the type picked by hand stays
	await page.getByText('White', { exact: true }).click();
	await pick('Appellation', 'Champagne');
	await expect(type('White')).toBeChecked();
	// an NV's form has the field whatever its type: a date in it makes the wine sparkling
	await page.getByLabel('Vintage').fill('NV');
	await disg.fill('Oct 2024');
	await disg.blur();
	await expect(type('Bubbles')).toBeChecked();
});

// the app on plain http (a NAS): no crypto.randomUUID there, outside https and localhost
test('a vineyard outline imported over plain http is drawn on the map', async ({ page }) => {
	await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(`/wines/${ids().plainWine}`);
	await page.locator('header.head .action-menu > button').click();
	await page.getByRole('menuitem', { name: /vineyard/ }).click();
	const tools = page.getByRole('toolbar');
	await expect(tools).toContainText('nothing drawn yet');
	const square = { type: 'Polygon', coordinates: [[[0.2, 47.1], [0.21, 47.1], [0.21, 47.11], [0.2, 47.11], [0.2, 47.1]]] };
	await tools.locator('input[type=file]').setInputFiles({ name: 'v.geojson', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(square)) });
	await expect(tools).toContainText('1 shape');
	expect(errors).toEqual([]);
});

// last: it merges the seeded duplicate
test('Needs attention checks again after a task fixed what it found', async ({ page }) => {
	await page.goto('/settings?tab=attention');
	const panel = page.getByRole('region', { name: 'Needs attention' });
	await expect(panel).toContainText('entered twice');
	await page.getByRole('tab', { name: 'Maintenance' }).click();
	await page.locator('#task-duplicates').getByRole('button', { name: 'Run' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Run' }).click(); // the app's own question
	await expect(page.getByText(/duplicate deleted/).first()).toBeVisible({ timeout: 15_000 });
	await page.getByRole('tab', { name: /Needs attention/ }).click();
	await expect(panel).not.toContainText('entered twice');
});

// (desktop Chromium scrolls them even when a phone's touch scrolling doesn't: a basic check, not that one)
test('a phone, the map full size: the cards over it scroll, up over its legend', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 700 });
	await page.goto(`/wines/${ids().wine}`);
	const card = page.locator('main header.head'); // the wine's card, at the top: its label makes it tall
	await expect(card).toBeVisible();
	const box = (await card.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + 10);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
	// scrolled up to the legend's place, the cards are over it (they used to scroll under it)
	await page.evaluate(() => scrollTo(0, document.querySelector('main header.head')!.getBoundingClientRect().top + scrollY - 60));
	const legend = (await page.locator('figure.big figcaption').boundingBox())!;
	const over = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('main'), [legend.x + 20, legend.y + legend.height / 2]);
	expect(over).toBe(true);
});

test.describe('a phone', () => {
	test.use({ viewport: { width: 390, height: 700 } });
	test("a shape tapped on the map shows its whole card, the cards scrolled up over the map sliding down for it", async ({ page }) => {
		await page.goto(`/wines/${ids().wine}`);
		const head = page.locator('main header.head');
		await expect(head).toBeVisible();
		// the cards scrolled up over the map (it stays): the card used to stay where it was, under them
		await page.evaluate(() => scrollTo(0, 150));
		await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(150);
		const top = (await head.boundingBox())!.y;
		expect(top).toBeGreaterThan(165);
		// the vineyard's shape, under the map's controls and above the cards
		const card = page.locator('.hover.card.pinned');
		// (tapped again till the map has drawn its shapes)
		await expect
			.poll(async () => {
				if (!(await card.count())) {
					await page.mouse.click(135, 155); // beside the page's handle
					// (a finger leaves: no hover)
					await page.mouse.move(195, 690);
				}
				return card.count();
			}, { timeout: 10_000 })
			.toBe(1);
		await expect
			.poll(async () => {
				const box = (await card.boundingBox())!;
				// (above the handle too: SheetHandle)
				return box.y >= 100 && box.y + box.height <= (await page.locator('.sheet-handle').boundingBox())!.y + 1;
			})
			.toBe(true);
	});
});

test("the home map: each page colours it by its own (no switch over it), a shape's card at its top", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	const map = page.locator('.home-map');
	await expect(map).toBeVisible();
	await expect(page.getByRole('group', { name: 'What colours the regions' })).toHaveCount(0);
	const card = page.locator('.home-map .hover.card');
	// (pointed at around the map till it has drawn a shape under the pointer)
	const spots = [...Array(48).keys()].map((i) => [300 + (i % 8) * 110, 120 + Math.floor(i / 8) * 110]);
	await expect
		.poll(async () => {
			for (const [x, y] of spots.splice(0, 4)) {
				await page.mouse.move(x, y);
				if (await card.count()) break;
			}
			return card.count();
		}, { timeout: 15_000 })
		.toBe(1);
	const top = (await map.boundingBox())!.y;
	expect((await card.boundingBox())!.y - top).toBeLessThan(20);
});

test("a grape's page: its description in its one card, the family beside it, the sources' credits", async ({ page }) => {
	const errors = errorsOf(page);
	await page.goto('/grapes/Cabernet%20Sauvignon');
	const card = page.locator('header.card section.about');
	await expect(card.getByRole('heading', { name: 'Origin' })).toBeVisible();
	await expect(page.getByText('Origin', { exact: true })).toHaveCount(1); // said once, not also as a fact
	await expect(card.getByRole('heading', { name: 'Ripening' })).toHaveCount(0); // the vine's sections wait for "More"
	await card.getByRole('button', { name: 'More' }).click();
	await expect(card.getByRole('heading', { name: 'Ripening' })).toBeVisible();
	await expect(card.getByText("Where it's planted")).toBeVisible();
	await expect(card.getByText(/Pl@ntGrape, Catalogue of Vines/)).toBeVisible();
	const side = (await page.locator('section.family').boundingBox())!;
	const main = (await page.locator('header.card').boundingBox())!;
	expect(side.x).toBeGreaterThan(main.x + main.width - 1);
	expect(Math.abs(side.width - main.width)).toBeLessThan(2); // half each
	const tabs = (await page.getByRole('tab', { name: /History/ }).boundingBox())!;
	expect(tabs.x).toBeGreaterThan(main.x + main.width - 1); // your wines under the family
	expect(tabs.y).toBeGreaterThan(side.y + side.height - 1);
	await expect(page.locator('section.family a', { hasText: 'Cabernet Franc' })).toBeVisible();
	if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
	expect(errors).toEqual([]);
});

test('Relief: on by default on the Plain map, turned off on one map, off on the others; not offered on Satellite', async ({ page }) => {
	await page.goto('/map');
	const relief = page.getByRole('button', { name: 'Relief', exact: true });
	await expect(relief).toHaveAttribute('aria-pressed', 'true');
	await relief.click();
	await expect(relief).toHaveAttribute('aria-pressed', 'false');
	await page.getByRole('button', { name: 'Satellite', exact: true }).click();
	await expect(relief).toBeDisabled();
	await page.goto(`/wines/${ids().wine}`);
	await expect(page.getByRole('button', { name: 'Relief', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('Contours: a toggle in the map legend beside Vineyards, on by default, remembered', async ({ page }) => {
	await page.goto(`/wines/${ids().wine}`);
	const toggle = page.getByRole('button', { name: 'Contours' });
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await page.reload();
	await expect(page.getByRole('button', { name: 'Contours' })).toHaveAttribute('aria-pressed', 'false');
});
