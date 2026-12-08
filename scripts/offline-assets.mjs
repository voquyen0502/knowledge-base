// After `astro build`, before encryption: list every file a book needs to be read offline (its
// pages, their images, CSS, JS and fonts) and embed the list in the book's index page, where the
// "Lưu để đọc offline" button (src/components/OfflineButton.astro) reads it. Running before
// encrypt.mjs means the list is encrypted along with the page.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = 'dist';
const BOOKS = join(DIST, 'books');
const PLACEHOLDER = '<script type="application/json" id="offline-assets">{}</script>';
const CANONICAL = /<link rel="canonical" href="([^"]+)"/;
const LOCAL_REF = /\b(?:src|href)="(\/[^"/][^"]*\.[a-z0-9]+)"/gi; // local files, not page links
const CSS_URL = /url\(\s*["']?([^"')]+)["']?\s*\)/g;
const JS_IMPORT = /(?:from\s*|import\s*\(?\s*)["'](\.{1,2}\/[^"']+\.js)["']/g;
// Other pages, sitemap, manifest; and the woff/ttf font fallbacks, never used by browsers that run
// service workers (they all take the woff2 listed first in each @font-face).
const SKIP = /\.(html|xml|webmanifest|woff|ttf)$/i;

const start = Date.now();
const read = (file) => readFileSync(file, 'utf8');
const pagePath = (html, file) => {
	const match = html.match(CANONICAL);
	if (!match) throw new Error(`[offline-assets] no canonical URL in ${file}`);
	return new URL(match[1]).pathname;
};

// The site base, e.g. "/knowledge-base/": the part of a page URL before "books/".
const shelf = read(join(BOOKS, 'index.html'));
const base = pagePath(shelf, 'dist/books/index.html').replace(/books\/$/, '');
const distPath = (url) => join(DIST, decodeURIComponent(url.slice(base.length)));

/** Local files referenced by the HTML, plus what their CSS (fonts, images) and JS (chunks) pull in. */
function collectAssets(html, into) {
	const queue = [...html.matchAll(LOCAL_REF)].map((m) => m[1]).filter((url) => url.startsWith(base));
	while (queue.length) {
		const url = queue.pop();
		if (into.has(url) || SKIP.test(url)) continue;
		into.add(url);
		const file = distPath(url);
		if (!existsSync(file)) throw new Error(`[offline-assets] referenced file missing: ${url}`);
		const pattern = url.endsWith('.css') ? CSS_URL : url.endsWith('.js') ? JS_IMPORT : null;
		if (!pattern) continue;
		for (const [, ref] of read(file).matchAll(pattern)) {
			if (ref.startsWith('data:') || /^[a-z]+:/i.test(ref)) continue;
			queue.push(ref.startsWith('/') ? ref : posix.join(posix.dirname(url), ref));
		}
	}
}

let total = 0;
for (const slug of readdirSync(BOOKS)) {
	const bookDir = join(BOOKS, slug);
	const indexFile = join(bookDir, 'index.html');
	if (!statSync(bookDir).isDirectory() || !existsSync(indexFile)) continue;

	const pages = new Set();
	const assets = new Set();
	// Every chapter page of both languages (en/ and vi/ folders), but not print/ or en/print/ (the whole book
	// again on one page). Old-URL redirect pages name their target as canonical URL, so they add no page of their own.
	const chapterDirs = readdirSync(bookDir)
		.filter((d) => d !== 'print')
		.flatMap((d) => (d === 'en' || d === 'vi' ? readdirSync(join(bookDir, d)).filter((c) => c !== 'print').map((c) => join(d, c)) : [d]));
	for (const file of [indexFile, ...chapterDirs.map((d) => join(bookDir, d, 'index.html')).filter(existsSync)]) {
		const html = read(file);
		pages.add(pagePath(html, file));
		collectAssets(html, assets);
	}

	const index = read(indexFile);
	if (!index.includes(PLACEHOLDER)) throw new Error(`[offline-assets] placeholder missing in ${indexFile}`);
	const list = JSON.stringify({ pages: [...pages].sort(), assets: [...assets].sort() });
	writeFileSync(indexFile, index.replace(PLACEHOLDER, `<script type="application/json" id="offline-assets">${list}</script>`));
	total += pages.size + assets.size;
	console.log(`[offline-assets] ${slug}: ${pages.size} pages, ${assets.size} files`);
}
console.log(`[offline-assets] ${total} entries in ${((Date.now() - start) / 1000).toFixed(1)}s`);
