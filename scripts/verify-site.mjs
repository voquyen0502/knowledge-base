// After `astro build`, before encryption: fail if the built site is missing a chapter page or a redirect,
// or if a chapter page links to something that is not there. Reads the content folders, not the book model,
// so it checks the model's output against an independent source.
//  1. Every chapter version (books/<slug>/<en|vi>/<chapter>.md, or books/<slug>/<chapter>.md in the old flat
//     layout) has a page.
//  2. Every old chapter URL of a book in the en/ and vi/ layout (/books/<slug>/<chapter>/) is a redirect to the
//     chapter's `vi` page if it has one, else its `en` page, and that page exists.
//  3. Every internal link (<a href>) and image (<img src>) of a chapter page points to a file of dist/. Dead links
//     that are part of the book text are listed in scripts/verify-site-known-broken.json and only warned about.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = 'dist';
const CONTENT = join('src', 'content', 'docs', 'books');
const LANGS = ['en', 'vi'];
const CANONICAL = /<link rel="canonical" href="([^"]+)"/;
const REFRESH = /<meta http-equiv="refresh" content="0;url=([^"]+)"/;
const REFS = /<(?:a\b[^>]*\bhref|img\b[^>]*\bsrc)="([^"]*)"/g;
const KNOWN_BROKEN = JSON.parse(readFileSync(join('scripts', 'verify-site-known-broken.json'), 'utf8'));

const start = Date.now();
const read = (file) => readFileSync(file, 'utf8');
const shelf = read(join(DIST, 'books', 'index.html')).match(CANONICAL);
if (!shelf) throw new Error('[verify-site] no canonical URL in dist/books/index.html');
// The site base, e.g. "/knowledge-base/": the part of a page URL before "books/".
const base = new URL(shelf[1]).pathname.replace(/books\/$/, '');
const pageFile = (dir) => join(DIST, 'books', ...dir.split('/'), 'index.html');
/** dist file of a site-absolute URL path, or undefined outside the site. */
const distFile = (path) => {
	if (!path.startsWith(base)) return undefined;
	const rel = decodeURIComponent(path.slice(base.length));
	return join(DIST, rel.endsWith('/') || rel === '' ? join(rel, 'index.html') : rel);
};
const stems = (dir) =>
	existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'index.md').map((f) => f.slice(0, -3)) : [];

const failures = [];
const warnings = [];
const chapterPages = []; // [dist file, URL path, book slug]
let redirects = 0;
for (const slug of readdirSync(CONTENT).filter((d) => statSync(join(CONTENT, d)).isDirectory())) {
	const versions = LANGS.flatMap((lang) => stems(join(CONTENT, slug, lang)).map((chapter) => ({ lang, chapter })));
	const flat = stems(join(CONTENT, slug));
	for (const dir of [...versions.map(({ lang, chapter }) => `${slug}/${lang}/${chapter}`), ...flat.map((c) => `${slug}/${c}`)]) {
		const file = pageFile(dir);
		if (existsSync(file)) chapterPages.push([file, `${base}books/${dir}/`, slug]);
		else failures.push(`no page for chapter books/${dir}`);
	}
	for (const chapter of new Set(versions.map((v) => v.chapter))) {
		const lang = versions.some((v) => v.chapter === chapter && v.lang === 'vi') ? 'vi' : 'en';
		const expected = `${base}books/${slug}/${lang}/${chapter}/`;
		const file = pageFile(`${slug}/${chapter}`);
		const target = existsSync(file) ? read(file).match(REFRESH)?.[1] : undefined;
		if (target !== expected) failures.push(`old URL books/${slug}/${chapter}/ redirects to ${target ?? 'nothing'}, not ${expected}`);
		else if (!existsSync(distFile(target))) failures.push(`old URL books/${slug}/${chapter}/ redirects to a missing page ${target}`);
		else redirects++;
	}
}

let links = 0;
for (const [file, url, slug] of chapterPages) {
	for (const [, ref] of read(file).matchAll(REFS)) {
		const clean = ref.split(/[?#]/)[0];
		if (!clean || /^[a-z][a-z0-9+.-]*:/i.test(clean)) continue; // in-page, remote, data:, mailto:
		const target = distFile(posix.normalize(clean.startsWith('/') ? clean : posix.join(url, clean)));
		if (!target) continue;
		links++;
		if (existsSync(target)) continue;
		if (KNOWN_BROKEN[slug]?.includes(ref)) warnings.push(`WARN ${url} links to missing ${ref} (known, in the book text)`);
		else failures.push(`${url} links to missing ${ref}`);
	}
}

console.log(
	`[verify-site] ${chapterPages.length} chapter pages, ${redirects} redirects, ${links} internal links checked in ${((Date.now() - start) / 1000).toFixed(1)}s`
);
if (warnings.length) console.warn(warnings.join('\n'));
if (failures.length) {
	console.error(failures.join('\n'));
	process.exit(1);
}
