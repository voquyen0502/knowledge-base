// Build-time full-text index for the encrypted /search/ page. One record per H2/H3 section so
// results can link straight to the heading. Heading slugs come from Astro's renderer, so they
// match the ids in the rendered page.
import { getCollection, render } from 'astro:content';
import type { Lang } from './book-model';

export interface SearchIndex {
	/** Book titles (title of each book's index page) */
	books: string[];
	/** [title, url, bookIndex, lang] per page; lang is the chapter version's, null for a book's index page */
	pages: [string, string, number, Lang | null][];
	/** [pageIndex, heading, slug, text] per section; heading/slug are '' for text before the first H2 */
	sections: [number, string, string, string][];
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^(#{2,6})\s+(.*)$/;

function toPlainText(markdown: string): string {
	return markdown
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // images → alt text
		.replace(/\[\^[^\]]+\]:?/g, '') // footnote markers
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links → text
		.replace(/<[^>]+>/g, ' ') // raw HTML
		.replace(/`+/g, '')
		.replace(/\*+/g, '')
		.replace(/^\s{0,3}(?:>\s?)+/gm, '') // blockquote markers
		.replace(/^\s*(?:[-+]|\d+\.)\s+/gm, '') // list markers
		.replace(/^\s*\|?\s*:?-{3,}.*$/gm, '') // table separator rows
		.replace(/\|/g, ' ')
		.replace(/\\\$/g, '$')
		.replace(/\s+/g, ' ')
		.trim();
}

export async function buildSearchIndex(base: string): Promise<SearchIndex> {
	const entries = (await getCollection('docs'))
		.filter((entry) => entry.id.startsWith('books/'))
		.sort((a, b) => a.id.localeCompare(b.id));

	const index: SearchIndex = { books: [], pages: [], sections: [] };
	const bookOf = new Map<string, number>(); // book slug → index in `books`

	for (const entry of entries) {
		const bookSlug = entry.id.split('/')[1];
		if (!bookOf.has(bookSlug)) {
			const bookIndexPage = entries.find((e) => e.id === `books/${bookSlug}`);
			bookOf.set(bookSlug, index.books.push(bookIndexPage?.data.title ?? bookSlug) - 1);
		}
		// Chapter versions live in books/<slug>/<en|vi>/ (docs/adr/0001-bilingual-book-layout.md).
		const lang = entry.id.split('/')[2];
		const pageLang = lang === 'en' || lang === 'vi' ? lang : null;
		const pageIndex = index.pages.push([entry.data.title, `${base}/${entry.id}/`, bookOf.get(bookSlug)!, pageLang]) - 1;
		// GFM adds a hidden "Footnotes" heading after the content; it has no markdown line.
		const headings = (await render(entry)).headings.filter(
			(h) => h.depth >= 2 && h.slug !== 'footnote-label'
		);
		if (headings.length === 0 && entry.body?.match(/^#{2,6}\s/m)) {
			console.warn(`[search-index] ${entry.id}: no rendered headings, linking sections to page top`);
		}

		let headingCursor = 0;
		let current = { heading: '', slug: '', lines: [] as string[] };
		const flush = () => {
			const text = toPlainText(current.lines.join('\n'));
			if (text || current.heading) {
				index.sections.push([pageIndex, current.heading, current.slug, text]);
			}
		};

		let inFence = false;
		for (const line of (entry.body ?? '').split('\n')) {
			if (FENCE.test(line)) {
				inFence = !inFence;
				continue; // code blocks are not indexed
			}
			if (inFence) continue;

			const match = line.match(HEADING);
			if (!match) {
				current.lines.push(line);
				continue;
			}
			const rendered = headings[headingCursor++];
			if (match[1].length > 3) {
				current.lines.push(match[2]); // H4+ stays inside its section
				continue;
			}
			flush();
			current = { heading: rendered?.text ?? toPlainText(match[2]), slug: rendered?.slug ?? '', lines: [] };
		}
		flush();

		if (headingCursor !== headings.length) {
			console.warn(
				`[search-index] ${entry.id}: ${headingCursor} markdown headings vs ${headings.length} rendered; anchors may be off`
			);
		}
	}
	return index;
}
