// The reader's chosen book language (EN/VI button, docs/adr/0001-bilingual-book-layout.md), kept in
// localStorage on this device only. Shared by the header button, the sidebar and the book/shelf links.
import type { Chapter, ChapterVersion, Lang } from './book-model';

export const LANGUAGE_KEY = 'book.lang.v1';

/** The chosen language, or undefined when the reader never chose (or storage is unavailable). */
export function readPreferredLang(storage: Pick<Storage, 'getItem'>): Lang | undefined {
	const value = storage.getItem(LANGUAGE_KEY);
	return value === 'en' || value === 'vi' ? value : undefined;
}

export function writePreferredLang(storage: Pick<Storage, 'setItem'>, lang: Lang): void {
	storage.setItem(LANGUAGE_KEY, lang);
}

/** The version to open: the preferred language when the chapter has it, else vi, else en. */
export function versionFor(chapter: Chapter, preferred: Lang | undefined): ChapterVersion {
	return (preferred && chapter.versions[preferred]) || (chapter.versions.vi ?? chapter.versions.en)!;
}
