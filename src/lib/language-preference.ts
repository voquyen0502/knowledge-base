// The reader's chosen book language (EN/VI button, docs/adr/0001-bilingual-book-layout.md), kept in
// localStorage on this device only. Shared by the header button, the sidebar and the book/shelf links.
import { isLang, type Lang } from './book-model.ts';

export const LANGUAGE_KEY = 'book.lang.v1';

/** The chosen language, or undefined when the reader never chose (or storage is unavailable). */
export function readPreferredLang(storage: Pick<Storage, 'getItem'>): Lang | undefined {
	const value = storage.getItem(LANGUAGE_KEY);
	return isLang(value) ? value : undefined;
}

export function writePreferredLang(storage: Pick<Storage, 'setItem'>, lang: Lang): void {
	storage.setItem(LANGUAGE_KEY, lang);
}
