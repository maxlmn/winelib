// @ts-check
// WineLib's website: the home page and the manual (Starlight). The guides, About the data and the MCP page are the
// app's own Markdown, copied in by scripts/sync.mjs. Published to GitHub Pages: SITE_URL and BASE_PATH set where
// (https://maxlmn.github.io + /winelib by default; a custom domain: SITE_URL=https://example.org BASE_PATH=/).
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

const site = process.env.SITE_URL || 'https://maxlmn.github.io'; // || : an unset repository variable is ''
const base = process.env.BASE_PATH || '/winelib';
const og = new URL(`${base.replace(/\/$/, '')}/og.jpg`, site).href;

export default defineConfig({
	site,
	base,
	integrations: [
		starlight({
			title: 'WineLib',
			description: 'Your wine cellar and tasting journal, on maps. Self-hosted, open source.',
			// the app's mark (app/web/scripts/brand.mjs draws it): its light and dark colours for each theme
			logo: { light: './src/assets/logo-light.svg', dark: './src/assets/logo-dark.svg', alt: '' },
			favicon: '/favicon.svg',
			head: [
				{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base.replace(/\/$/, '')}/apple-touch-icon.png` } },
				// the picture shown when a page is shared (1200 x 630)
				{ tag: 'meta', attrs: { property: 'og:image', content: og } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
				{ tag: 'meta', attrs: { property: 'og:image:alt', content: "WineLib: a Côte-Rôtie vineyard on the map" } },
				{ tag: 'meta', attrs: { name: 'twitter:image', content: og } }
			],
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/maxlmn/winelib' }],
			customCss: ['./src/styles/site.css'],
			components: { Footer: './src/components/Footer.astro' },
			lastUpdated: false,
			sidebar: [
				{ label: 'Start', items: ['install', 'guide/first-steps', 'upkeep'] },
				{
					label: 'Guides',
					items: ['guide/cellar', 'guide/tastings', 'guide/maps', 'guide/drawing', 'guide/grapes', 'guide/imports']
				},
				{ label: 'More', items: ['mcp', 'integrations', 'about/data'] }
			]
		})
	]
});
