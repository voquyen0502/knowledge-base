// Books on the shelf, built from src/content/docs/books/<slug>/: metadata from the `book` frontmatter
// of index.md, chapters from the other pages (ordered like the sidebar), reading time from word count.
import { getCollection, type CollectionEntry } from 'astro:content';

export { formatDuration } from './format';

type BookMeta = NonNullable<CollectionEntry<'docs'>['data']['book']>;

/** Reading speed (words per minute) by book language; Vietnamese words are single syllables. */
const WORDS_PER_MINUTE = { vi: 200, en: 230 } as const;
const DEFAULT_LANG = 'vi';

export const LANGUAGE_LABELS = { vi: 'Tiếng Việt', en: 'Tiếng Anh' } as const;

export interface Chapter {
	/** Content collection id, e.g. books/release-it/ch01. */
	id: string;
	title: string;
	href: string;
	minutes: number;
}

export interface Book {
	slug: string;
	title: string;
	href: string;
	meta: BookMeta;
	lang: keyof typeof WORDS_PER_MINUTE;
	chapters: Chapter[];
	minutes: number;
}

const countWords = (markdown: string) =>
	markdown
		.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1/gm, ' ') // code blocks are skimmed, not read
		.split(/\s+/)
		.filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

const byOrder = (a: number | undefined, b: number | undefined) => (a ?? Infinity) - (b ?? Infinity);

let cache: Promise<Book[]> | undefined;

/** All books, in shelf order. Computed once per build. */
export function getBooks(): Promise<Book[]> {
	cache ??= load();
	return cache;
}

async function load(): Promise<Book[]> {
	const base = import.meta.env.BASE_URL.replace(/\/$/, '');
	const entries = await getCollection('docs', (entry) => entry.id.startsWith('books/'));
	const books = entries
		.filter((entry) => /^books\/[^/]+$/.test(entry.id))
		.map((index): Book => {
			const slug = index.id.split('/')[1];
			const meta = index.data.book ?? {};
			const lang = meta.lang ?? DEFAULT_LANG;
			const chapters = entries
				.filter((entry) => entry.id.startsWith(`books/${slug}/`))
				.sort((a, b) => byOrder(a.data.sidebar.order, b.data.sidebar.order) || a.id.localeCompare(b.id))
				.map((entry) => ({
					id: entry.id,
					title: entry.data.title,
					href: `${base}/${entry.id}/`,
					minutes: Math.max(1, Math.round(countWords(entry.body ?? '') / WORDS_PER_MINUTE[lang])),
				}));
			if (!index.data.book) console.warn(`[books] ${slug}: no \`book\` metadata in index.md frontmatter`);
			return {
				slug,
				title: index.data.title,
				href: `${base}/${index.id}/`,
				meta,
				lang,
				chapters,
				minutes: chapters.reduce((sum, chapter) => sum + chapter.minutes, 0),
			};
		});
	return books.sort((a, b) => byOrder(a.meta.order, b.meta.order) || a.title.localeCompare(b.title, 'vi'));
}
