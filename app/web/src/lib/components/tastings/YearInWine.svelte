<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { H, W, draw, duration, layout, type Kind, type Theme, type YearItem } from '#lib/yearInWine.ts';

	/** A year in wine: the year's tastings as dots, by month as they were drunk, then by region; or in restaurants:
	 * its meals out, then by country, with their stars (yearInWine.ts). Played here; saved as a picture (the mosaic)
	 * or a video (the whole of it), or shared from a phone. */
	let { wines, meals, onclose }: { wines: YearItem[]; meals: YearItem[]; onclose: () => void } = $props();

	let kind = $state<Kind>('wine');
	const items = $derived(kind === 'restaurants' ? meals : wines);
	const years = $derived([...new Set(items.map((t) => +t.date?.slice(0, 4)).filter(Boolean))].sort((a, b) => b - a));
	// the year under way, from December (a year's worth by then); else the last whole one
	const now = new Date();
	let year = $state(0);
	$effect.pre(() => {
		if (!years.includes(year)) year = years.find((y) => y < now.getFullYear() || now.getMonth() === 11) ?? years[0] ?? now.getFullYear();
	});
	let theme = $state<Theme>(
		typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
	);
	const L = $derived(layout(items, year, kind));

	let canvas = $state<HTMLCanvasElement>();
	let frame = 0;
	let start = 0;
	let recording = $state(false);
	let error = $state('');
	const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const canShare = typeof navigator !== 'undefined' && !!navigator.canShare;

	function render(t: number) {
		const ctx = canvas?.getContext('2d');
		if (ctx) draw(ctx, L, t, theme);
	}
	function play(onend?: () => void) {
		cancelAnimationFrame(frame);
		start = performance.now();
		const step = (now: number) => {
			const t = (now - start) / 1000;
			render(t);
			if (t < duration(L)) frame = requestAnimationFrame(step);
			else onend?.();
		};
		frame = requestAnimationFrame(step);
	}
	// a new year or theme: from the start (or straight to the mosaic, without motion)
	$effect(() => {
		void L, void theme;
		if (!canvas) return;
		document.fonts.ready.then(() => (still ? render(duration(L)) : play()));
	});
	onDestroy(() => cancelAnimationFrame(frame));

	const name = (ext: string) => `winelib-${year}-in-${kind === 'restaurants' ? 'restaurants' : kind === 'vintages' ? 'wine-vintages' : 'wine'}.${ext}`;
	async function deliver(blob: Blob, filename: string) {
		const file = new File([blob], filename, { type: blob.type });
		try {
			if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
		} catch (e) {
			if ((e as Error)?.name === 'AbortError') return;
		}
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}

	async function savePicture() {
		error = '';
		cancelAnimationFrame(frame);
		render(duration(L));
		const blob = await new Promise<Blob | null>((ok) => canvas!.toBlob(ok, 'image/png'));
		if (blob) await deliver(blob, name('png'));
		else error = 'Couldn’t make the picture';
	}

	// the video: the canvas recorded while it plays once (MP4 where the browser records it, Safari; else WebM)
	const videoType = () =>
		['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(
			(t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
		);
	async function saveVideo() {
		error = '';
		const type = videoType();
		if (!canvas || !type) return (error = 'This browser can’t record a video: save the picture instead');
		recording = true;
		await tick();
		const stream = canvas.captureStream(30);
		const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
		const parts: Blob[] = [];
		rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
		rec.onstop = async () => {
			recording = false;
			stream.getTracks().forEach((t) => t.stop());
			const blob = new Blob(parts, { type: type.split(';')[0] });
			if (blob.size) await deliver(blob, name(type.startsWith('video/mp4') ? 'mp4' : 'webm'));
			else error = 'The recording came out empty';
		};
		rec.start();
		play(() => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 300));
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && !recording && onclose()} />

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && !recording && onclose()}>
	<div class="sheet card" role="dialog" aria-modal="true" aria-label="A year in wine">
		<div class="head">
			<h2>A year {kind === 'restaurants' ? 'in restaurants' : 'in wine'}</h2>
			<button class="close" onclick={onclose} disabled={recording} aria-label="Close">✕</button>
		</div>
		<div class="controls">
			<div class="seg" role="group" aria-label="What">
				<button class:on={kind === 'wine'} disabled={recording} onclick={() => (kind = 'wine')}>Regions</button>
				<button class:on={kind === 'vintages'} disabled={recording} onclick={() => (kind = 'vintages')}>Vintages</button>
				<button class:on={kind === 'restaurants'} disabled={recording || !meals.length} onclick={() => (kind = 'restaurants')}>Restaurants</button>
			</div>
			<select aria-label="Year" bind:value={year} disabled={recording}>
				{#each years as y (y)}<option value={y}>{y}</option>{/each}
			</select>
			<div class="seg" role="group" aria-label="Background">
				<button class:on={theme === 'light'} disabled={recording} onclick={() => (theme = 'light')}>Light</button>
				<button class:on={theme === 'dark'} disabled={recording} onclick={() => (theme = 'dark')}>Dark</button>
			</div>
			<button class="btn" onclick={() => play()} disabled={recording || !L.count}>↻ Replay</button>
		</div>
		<canvas bind:this={canvas} width={W} height={H} aria-label={kind !== 'restaurants' ? `${L.count} wines in ${year}, by month then by ${kind === 'vintages' ? 'vintage' : 'region'}` : `${L.count} restaurant meals in ${year}, by month then by country`}></canvas>
		{#if !L.count}<p class="muted small">Nothing in {year}{kind !== 'restaurants' ? ' with these filters' : ''}.</p>{/if}
		<div class="foot">
			<span class="muted small">{kind !== 'restaurants' ? 'The page’s filters apply (a region, a colour…), not its period.' : 'Every meal out: restaurants, bistros and bars, one a day at each.'}</span>
			{#if error}<span class="error">{error}</span>{/if}
			<button class="btn" onclick={savePicture} disabled={recording || !L.count}>{canShare ? 'Picture…' : '↓ Picture'}</button>
			<button class="btn primary" onclick={saveVideo} disabled={recording || !L.count}>
				{recording ? 'Recording…' : canShare ? 'Video…' : '↓ Video'}
			</button>
		</div>
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 50;
		background: rgba(0, 0, 0, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
	}
	.sheet {
		width: min(600px, 100%);
		max-height: calc(100vh - 32px);
		overflow: auto;
		padding: 18px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.head {
		display: flex;
		align-items: center;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	.close {
		margin-left: auto;
		border: none;
		background: none;
		font-size: 18px;
		cursor: pointer;
		color: var(--muted);
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.seg {
		display: inline-flex;
		border: 1px solid var(--border);
		border-radius: 8px;
		overflow: hidden;
	}
	.seg button {
		border: none;
		background: none;
		padding: 6px 11px;
		font-size: 13px;
		cursor: pointer;
		color: var(--muted);
	}
	.seg button.on {
		background: var(--accent);
		color: var(--on-accent);
	}
	canvas {
		display: block;
		width: 100%;
		/* the whole picture in view, however short the window */
		max-height: calc(100vh - 220px);
		object-fit: contain;
		aspect-ratio: 4 / 5;
		border-radius: 10px;
		border: 1px solid var(--border);
	}
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.foot .muted {
		margin-right: auto;
	}
	.small {
		font-size: 12px;
	}
	.error {
		color: var(--down);
		font-size: 12px;
	}
</style>
