// After `astro build`, before encryption: fail if the built site is missing a chapter page or a redirect,
// or if a chapter page links to something that is not there. Reads the content folders, not the book model,
// so it checks the model's output against an independent source.
//  1. Every chapter version (books/<slug>/<en|vi>/<chapter>.md) has a page.
//  2. Every old chapter URL (/books/<slug>/<chapter>/) is a redirect to the
//     chapter's `vi` page if it has one, else its `en` page, and that page exists.
//  3. Every book has a print page books/<slug>/print/ printing each chapter's `vi` version, else its `en` one,
//     and, if it has `en` chapters, books/<slug>/en/print/ printing each chapter's `en` version, else its `vi` one.
//  4. Every internal link (<a href>) and image (<img src>) of a chapter page points to a file of dist/. Dead links
//     that are part of the book text are listed in scripts/verify-site-known-broken.json and only warned about.
//  5. Every chapter with both versions has the EN/VI button on both pages, linking to the other (existing) page,
//     and both pages have the same number of content headings; a chapter with one version has no button.
//  6. Every chapter page's prev/next links (Starlight's .pagination-links, used by public/swipe-nav.js) are its
//     neighbours in the book's chapter list in the page's language (each chapter in that language, else in the
//     other; ordered by the en version's sidebar.order, else the vi one's, then file name). Before the first
//     chapter comes the book page; after the last, another book's page or nothing.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = 'dist';
const CONTENT = join('src', 'content', 'docs', 'books');
const LANGS = ['en', 'vi'];
const CANONICAL = /<link rel="canonical" href="([^"]+)"/;
const REFRESH = /<meta http-equiv="refresh" content="0;url=([^"]+)"/;
const PRINT_CHAPTER = /<section class="print-chapter"[^>]*\blang="([a-z]+)"/g;
const LANG_SWITCH = /<a\b[^>]*\bdata-lang-switch\b[^>]*>/;
const REFS = /<(?:a\b[^>]*\bhref|img\b[^>]*\bsrc)="([^"]*)"/g;
const PAGINATION = /<a href="([^"]+)" rel="(prev|next)"/g;
const SIDEBAR_ORDER = /^---\r?\n[\s\S]*?^sidebar:\r?\n(?:[ \t]+.*\r?\n)*?[ \t]+order:[ \t]*(-?\d+)/m;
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

/** h1–h6 of the content area (up to </main>), less the "Footnotes" heading added by the Markdown renderer. */
const contentHeadings = (html) => {
	const content = html.slice(html.indexOf('class="sl-markdown-content"'), html.indexOf('</main>'));
	return (content.match(/<h[1-6]\b(?![^>]*\bid="footnote-label")/g) ?? []).length;
};

const failures = [];
const warnings = [];
const chapterPages = []; // [dist file, URL path, book slug]
const pagination = []; // [dist file, page URL, { prev, next } expected; next null = another book's page or none]
let redirects = 0;
let printPages = 0;
let switches = 0;
for (const slug of readdirSync(CONTENT).filter((d) => statSync(join(CONTENT, d)).isDirectory())) {
	const versions = LANGS.flatMap((lang) => stems(join(CONTENT, slug, lang)).map((chapter) => ({ lang, chapter })));
	for (const dir of versions.map(({ lang, chapter }) => `${slug}/${lang}/${chapter}`)) {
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
	const chapters = [...new Set(versions.map((v) => v.chapter))];
	// 6. The chapter list of each language, and the expected prev/next of each page.
	const orderOf = (lang, chapter) => {
		const file = join(CONTENT, slug, lang, `${chapter}.md`);
		const match = existsSync(file) ? read(file).match(SIDEBAR_ORDER) : null;
		return match ? Number(match[1]) : undefined;
	};
	const order = (chapter) => orderOf('en', chapter) ?? orderOf('vi', chapter) ?? Infinity;
	const ordered = [...chapters].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
	for (const lang of LANGS) {
		const list = ordered.map((chapter) => {
			const l = versions.some((v) => v.chapter === chapter && v.lang === lang) ? lang : LANGS.find((x) => x !== lang);
			return `${base}books/${slug}/${l}/${chapter}/`;
		});
		for (const { chapter } of versions.filter((v) => v.lang === lang)) {
			const n = ordered.indexOf(chapter);
			const prev = n === 0 ? `${base}books/${slug}/` : list[n - 1];
			const next = n === list.length - 1 ? null : list[n + 1];
			pagination.push([pageFile(`${slug}/${lang}/${chapter}`), `${base}books/${slug}/${lang}/${chapter}/`, slug, { prev, next }]);
		}
	}
	const printEditions = versions.some((v) => v.lang === 'en') ? ['vi', 'en'] : ['vi'];
	for (const lang of printEditions) {
		const dir = lang === 'vi' ? `${slug}/print` : `${slug}/en/print`;
		const file = pageFile(dir);
		if (!existsSync(file)) {
			failures.push(`no ${lang} print page books/${dir}/`);
			continue;
		}
		// Chapter order is the model's; compare how many chapters print in each language.
		const fallback = lang === 'vi' ? 'en' : 'vi';
		const has = (chapter, l) => versions.some((v) => v.chapter === chapter && v.lang === l);
		const tally = (langs) => LANGS.map((l) => `${langs.filter((x) => x === l).length} ${l}`).join(' + ');
		const expected = tally(chapters.map((chapter) => (has(chapter, lang) ? lang : fallback)));
		const printed = tally([...read(file).matchAll(PRINT_CHAPTER)].map((m) => m[1]));
		if (printed !== expected) failures.push(`print page books/${dir}/ prints ${printed} chapters, expected ${expected}`);
		else printPages++;
	}
	// 5. EN/VI button: on chapters with both versions only, linking to the other version, whose page has as many
	//    content headings (what the button counts to keep the reading position; src/lib/language-switch.ts).
	for (const chapter of new Set(versions.map((v) => v.chapter))) {
		const langs = LANGS.filter((lang) => versions.some((v) => v.chapter === chapter && v.lang === lang));
		const pages = langs.map((lang) => [lang, pageFile(`${slug}/${lang}/${chapter}`)]).filter(([, f]) => existsSync(f));
		for (const [lang, file] of pages) {
			const html = read(file);
			const button = html.match(LANG_SWITCH);
			const other = langs.length === 2 ? `${base}books/${slug}/${LANGS.find((l) => l !== lang)}/${chapter}/` : undefined;
			const href = button?.[0].match(/\bhref="([^"]+)"/)?.[1];
			if (href !== other) failures.push(`books/${slug}/${lang}/${chapter}/ EN/VI button links to ${href ?? 'nothing'}, not ${other ?? 'nothing'}`);
			else if (other && !existsSync(distFile(other))) failures.push(`books/${slug}/${lang}/${chapter}/ EN/VI button links to a missing page ${other}`);
			else if (other) switches++;
		}
		if (pages.length === 2) {
			const [en, vi] = pages.map(([, f]) => contentHeadings(read(f)));
			if (en !== vi) failures.push(`books/${slug}/*/${chapter}/ en page has ${en} content headings, vi page has ${vi}`);
		}
	}
}

let paginated = 0;
for (const [file, url, slug, expected] of pagination) {
	if (!existsSync(file)) continue; // reported above
	const html = read(file);
	const found = Object.fromEntries([...html.slice(html.indexOf('class="pagination-links')).matchAll(PAGINATION)].map((m) => [m[2], m[1]]));
	const nextOk =
		expected.next === null
			? found.next === undefined || (/^books\/[^/]+\/$/.test(found.next.slice(base.length)) && !found.next.startsWith(`${base}books/${slug}/`))
			: found.next === expected.next;
	if (found.prev !== expected.prev) failures.push(`${url} prev links to ${found.prev ?? 'nothing'}, not ${expected.prev}`);
	else if (!nextOk) failures.push(`${url} next links to ${found.next ?? 'nothing'}, not ${expected.next ?? "another book's page or nothing"}`);
	else if (found.next && !existsSync(distFile(found.next))) failures.push(`${url} next links to a missing page ${found.next}`);
	else paginated++;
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
	`[verify-site] ${chapterPages.length} chapter pages, ${redirects} redirects, ${printPages} print pages, ${switches} EN/VI buttons, ${paginated} prev/next pairs, ${links} internal links checked in ${((Date.now() - start) / 1000).toFixed(1)}s`
);
if (warnings.length) console.warn(warnings.join('\n'));
if (failures.length) {
	console.error(failures.join('\n'));
	process.exit(1);
}
