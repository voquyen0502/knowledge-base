// Pure part of the book model: content entries in, books out. No `astro:content` here, so it runs under `node --test`.
// Books live in books/<slug>/: metadata from the `book` frontmatter of index.md, chapters from the other pages
// (ordered like the sidebar), reading time from word count.

/** Reading speed (words per minute) by book language; Vietnamese words are single syllables. */
const WORDS_PER_MINUTE = { vi: 200, en: 230 } as const;
const DEFAULT_LANG = 'vi';

/** The fields of the `book` frontmatter the model reads; the rest is passed through untouched. */
export interface BookMetaBase {
	lang?: keyof typeof WORDS_PER_MINUTE;
	order?: number;
}

/** The fields of a content collection entry the model reads. */
export interface BookEntry<M extends BookMetaBase = BookMetaBase> {
	id: string;
	body?: string;
	data: { title: string; sidebar: { order?: number }; book?: M };
}

export interface Chapter {
	/** Content collection id, e.g. books/release-it/ch01. */
	id: string;
	title: string;
	href: string;
	minutes: number;
}

export interface Book<M extends BookMetaBase = BookMetaBase> {
	slug: string;
	title: string;
	href: string;
	meta: Partial<M>;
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

/** Books from the docs entries under books/ (other entries are ignored), in shelf order. `base` has no trailing slash. */
export function buildBooks<M extends BookMetaBase>(allEntries: BookEntry<M>[], base: string): Book<M>[] {
	const entries = allEntries.filter((entry) => entry.id.startsWith('books/'));
	const books = entries
		.filter((entry) => /^books\/[^/]+$/.test(entry.id))
		.map((index): Book<M> => {
			const slug = index.id.split('/')[1];
			const meta: Partial<M> = index.data.book ?? {};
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
