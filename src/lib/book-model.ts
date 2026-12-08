// Pure part of the book model: content entries in, books out. No `astro:content` here, so it runs under `node --test`.
// Books live in books/<slug>/: metadata from the `book` frontmatter of index.md, chapters from the other pages
// (ordered like the sidebar), reading time from word count.
// Layout (docs/adr/0001-bilingual-book-layout.md): chapters in books/<slug>/en/ and books/<slug>/vi/, one chapter
// being the pages with the same file name (slug). A book's languages follow from the versions present.

/** Reading speed (words per minute) by book language; Vietnamese words are single syllables. */
const WORDS_PER_MINUTE = { vi: 200, en: 230 } as const;
/** Language of a book without chapters (the site's own language). */
const DEFAULT_LANG = 'vi';

export type Lang = keyof typeof WORDS_PER_MINUTE;
const LANGS: Lang[] = ['en', 'vi'];

/** A value (stored, from a URL or a data attribute) that is one of the model's languages. */
export const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** The versions present, in language order. */
export const versionsOf = <V>(versions: Partial<Record<Lang, V>>): V[] =>
	LANGS.flatMap((lang) => {
		const version = versions[lang];
		return version === undefined ? [] : [version];
	});

/** The fields of the `book` frontmatter the model reads; the rest is passed through untouched. */
export interface BookMetaBase {
	order?: number;
}

/** The fields of a content collection entry the model reads. */
export interface BookEntry<M extends BookMetaBase = BookMetaBase> {
	id: string;
	body?: string;
	data: { title: string; sidebar: { order?: number }; book?: M };
}

/** One language version of a chapter: one page. */
export interface ChapterVersion {
	/** Content collection id, e.g. books/release-it/en/ch01. */
	id: string;
	lang: Lang;
	title: string;
	href: string;
	minutes: number;
	/** Markdown headings outside code blocks; the versions of a chapter must have the same number. */
	headings: number;
}

export interface Chapter {
	/** File name shared by the versions, e.g. ch01. */
	slug: string;
	versions: Partial<Record<Lang, ChapterVersion>>;
}

export interface Book<M extends BookMetaBase = BookMetaBase> {
	slug: string;
	title: string;
	href: string;
	meta: Partial<M>;
	/** Language the book is read in by default: `vi` when translated, else `en`. */
	lang: Lang;
	/** Languages of the chapter versions present. */
	languages: Lang[];
	chapters: Chapter[];
	/** Reading time of the default versions. */
	minutes: number;
}

/** Vietnamese name of each language, as used in a sentence ("bản tiếng Anh"). */
export const LANGUAGE_LABELS: Record<Lang, string> = { en: 'tiếng Anh', vi: 'tiếng Việt' };

/** Shelf label of a book's languages, e.g. "Tiếng Anh · Tiếng Việt". */
export const languagesLabel = (languages: Lang[]) =>
	languages.map((lang) => LANGUAGE_LABELS[lang].replace(/^./, (c) => c.toUpperCase())).join(' · ');

/** The version a chapter opens in by default: `vi` if translated, else `en`. */
export const defaultVersion = (chapter: Chapter): ChapterVersion => (chapter.versions.vi ?? chapter.versions.en)!;

/** A book's chapters as the sidebar and the book page list them in one language. */
export interface ListedChapter<V> {
	/** The chapter's slug (file name shared by its versions). */
	slug: string;
	version: V;
	/** "EN"/"VI" when the chapter has no version in the list's language and this one is shown instead. */
	label?: string;
}

/**
 * One entry per chapter, in `lang` when the book has it (else the book's default language); a chapter without a
 * version in that language shows its other version, labelled. Structural types, so the browser can pass the
 * JSON it was given.
 */
export function chapterList<V extends { lang: Lang }>(
	book: { lang: Lang; languages: Lang[]; chapters: { slug: string; versions: Partial<Record<Lang, V>> }[] },
	lang: Lang | undefined,
): ListedChapter<V>[] {
	const listLang = lang && book.languages.includes(lang) ? lang : book.lang;
	return book.chapters.map(({ slug, versions }) => {
		const version = (versions[listLang] ?? versions.vi ?? versions.en)!;
		return version.lang === listLang ? { slug, version } : { slug, version, label: version.lang.toUpperCase() };
	});
}

/** The chapter version with this content collection id (e.g. books/release-it/en/ch01), with its book and chapter. */
export function findVersion<B extends Book>(
	books: B[],
	id: string,
): { book: B; chapter: Chapter; version: ChapterVersion } | undefined {
	for (const book of books)
		for (const chapter of book.chapters)
			for (const version of versionsOf(chapter.versions)) if (version.id === id) return { book, chapter, version };
	return undefined;
}

export interface PageLink {
	href: string;
	label: string;
}

/**
 * Previous/next page of a chapter page: its neighbours in the chapter list of the page's language (the list the
 * sidebar shows), the book page before the first chapter, the next book's page (shelf order) after the last.
 * Undefined for pages that are not a chapter version.
 */
export function chapterNeighbours(books: Book[], id: string): { prev?: PageLink; next?: PageLink } | undefined {
	const found = findVersion(books, id);
	if (!found) return undefined;
	const { book, chapter, version } = found;
	const list = chapterList(book, version.lang);
	const n = list.findIndex((item) => item.slug === chapter.slug);
	const link = (item: ListedChapter<ChapterVersion> | undefined) => item && { href: item.version.href, label: item.version.title };
	const nextBook = books[books.indexOf(book) + 1];
	return {
		prev: n === 0 ? { href: book.href, label: book.title } : link(list[n - 1]),
		next: n === list.length - 1 ? nextBook && { href: nextBook.href, label: nextBook.title } : link(list[n + 1]),
	};
}

const CODE_BLOCK = /^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1/gm;

const countWords = (markdown: string) =>
	markdown
		.replace(CODE_BLOCK, ' ') // code blocks are skimmed, not read
		.split(/\s+/)
		.filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

const countHeadings = (markdown: string) => (markdown.replace(CODE_BLOCK, '').match(/^ {0,3}#{1,6}(?:[ \t]|$)/gm) ?? []).length;

const byOrder = (a: number | undefined, b: number | undefined) => (a ?? Infinity) - (b ?? Infinity);

/** Books from the docs entries under books/ (other entries are ignored), in shelf order. `base` has no trailing slash. */
export function buildBooks<M extends BookMetaBase>(allEntries: BookEntry<M>[], base: string): Book<M>[] {
	const entries = allEntries.filter((entry) => entry.id.startsWith('books/'));
	const books = entries
		.filter((entry) => /^books\/[^/]+$/.test(entry.id))
		.map((index): Book<M> => {
			const slug = index.id.split('/')[1];
			const meta: Partial<M> = index.data.book ?? {};
			const chapters = new Map<string, Chapter & { order?: number }>();
			entries
				.filter((entry) => entry.id.startsWith(`books/${slug}/`))
				.sort((a, b) => byOrder(a.data.sidebar.order, b.data.sidebar.order) || a.id.localeCompare(b.id))
				.forEach((entry) => {
					const [lang, chapterSlug, ...rest] = entry.id.slice(`books/${slug}/`.length).split('/');
					if (!isLang(lang) || chapterSlug === undefined || rest.length) {
						console.warn(`[books] ${slug}: ${entry.id} is not in en/ or vi/, so it is not a chapter`);
						return;
					}
					const chapter = chapters.get(chapterSlug) ?? { slug: chapterSlug, versions: {} };
					// `en` (the Original) sets the chapter order; a `vi`-only chapter keeps its own.
					if (lang === 'en' || chapter.order === undefined) chapter.order = entry.data.sidebar.order;
					chapter.versions[lang] = {
						id: entry.id,
						lang,
						title: entry.data.title,
						href: `${base}/${entry.id}/`,
						minutes: Math.max(1, Math.round(countWords(entry.body ?? '') / WORDS_PER_MINUTE[lang])),
						headings: countHeadings(entry.body ?? ''),
					};
					chapters.set(chapterSlug, chapter);
				});
			for (const { slug: chapterSlug, versions: { en, vi } } of chapters.values()) {
				if (en && vi && en.headings !== vi.headings)
					throw new Error(
						`[books] ${slug}/${chapterSlug}: en has ${en.headings} headings, vi has ${vi.headings}; the versions of a chapter must have the same headings`,
					);
			}
			const ordered = [...chapters.values()]
				.sort((a, b) => byOrder(a.order, b.order) || a.slug.localeCompare(b.slug))
				.map(({ slug, versions }) => ({ slug, versions }));
			const languages = LANGS.filter((lang) => ordered.some((chapter) => chapter.versions[lang]));
			if (!index.data.book) console.warn(`[books] ${slug}: no \`book\` metadata in index.md frontmatter`);
			return {
				slug,
				title: index.data.title,
				href: `${base}/${index.id}/`,
				meta,
				lang: languages.includes('vi') ? 'vi' : (languages[0] ?? DEFAULT_LANG),
				languages,
				chapters: ordered,
				minutes: ordered.reduce((sum, chapter) => sum + defaultVersion(chapter).minutes, 0),
			};
		});
	return books.sort((a, b) => byOrder(a.meta.order, b.meta.order) || a.title.localeCompare(b.title, 'vi'));
}

export interface PrintEdition {
	lang: Lang;
	href: string;
	/** One version per chapter: the edition's language, else the other one. */
	chapters: ChapterVersion[];
}

/** Print pages of a book: `vi` at /print/ (every book), the Original `en` at /en/print/ (books with `en`). */
export function printEditions(book: Book): PrintEdition[] {
	const edition = (lang: Lang, href: string): PrintEdition => ({
		lang,
		href,
		chapters: book.chapters.map(({ versions }) => (versions[lang] ?? versions[lang === 'vi' ? 'en' : 'vi'])!),
	});
	return [edition('vi', `${book.href}print/`), ...(book.languages.includes('en') ? [edition('en', `${book.href}en/print/`)] : [])];
}

/** Old chapter URLs (/books/<book>/<chapter>/, before en/ and vi/), with the version they redirect to. */
export function legacyRedirects(books: Book[]): { book: string; chapter: string; to: string }[] {
	return books.flatMap((book) =>
		book.chapters.map((chapter) => ({ book: book.slug, chapter: chapter.slug, to: defaultVersion(chapter).href })),
	);
}
