// Books on the shelf: reads the docs content collection and hands it to the pure book model (./book-model).
import { getCollection, type CollectionEntry } from 'astro:content';
import { buildBooks, type Book as ModelBook } from './book-model';

export { formatDuration } from './format';
export { defaultVersion, legacyRedirects } from './book-model';
export type { Chapter, ChapterVersion, Lang } from './book-model';

type BookMeta = NonNullable<CollectionEntry<'docs'>['data']['book']>;
export type Book = ModelBook<BookMeta>;

export const LANGUAGE_LABELS = { vi: 'Tiếng Việt', en: 'Tiếng Anh' } as const;

let cache: Promise<Book[]> | undefined;

/** All books, in shelf order. Computed once per build. */
export function getBooks(): Promise<Book[]> {
	cache ??= load();
	return cache;
}

async function load(): Promise<Book[]> {
	const base = import.meta.env.BASE_URL.replace(/\/$/, '');
	const entries = await getCollection('docs', (entry) => entry.id.startsWith('books/'));
	return buildBooks(entries, base);
}
