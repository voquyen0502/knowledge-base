// Chapter links of the sidebar and the book pages in the reader's chosen language. The pages render them in the
// default language (vi when translated, else en); in the browser, links marked data-chapter="<slug>/<chapter>"
// are switched to the chosen language (./language-preference) from the books' data embedded in the page.
import { chapterList, type Book, type Lang } from './book-model';
import { readPreferredLang } from './language-preference';

/** What the browser needs of a book to list its chapters in any language. */
export interface BookLinks {
	slug: string;
	lang: Lang;
	languages: Lang[];
	chapters: { slug: string; versions: Partial<Record<Lang, { lang: Lang; href: string; title: string; minutes: number }>> }[];
}

export const bookLinks = (book: Book): BookLinks => ({
	slug: book.slug,
	lang: book.lang,
	languages: book.languages,
	chapters: book.chapters.map(({ slug, versions }) => ({
		slug,
		versions: Object.fromEntries(
			Object.values(versions).map(({ lang, href, title, minutes }) => [lang, { lang, href, title, minutes }]),
		),
	})),
});

/** The chosen language, or undefined when none was chosen or storage is unavailable. */
export function storedLang(): Lang | undefined {
	try {
		return readPreferredLang(localStorage);
	} catch (error) {
		console.warn(`[lang] cannot read the chosen language: ${error instanceof Error ? error.name : error}`);
		return undefined;
	}
}

/** Points the chapter links under `root` at the versions listed in `lang`: href, title ([data-chapter-title]) and label ([data-lang-label]). */
export function relinkChapters(root: ParentNode, books: BookLinks[], lang: Lang | undefined): void {
	for (const book of books) {
		chapterList(book, lang).forEach(({ version, label }, n) => {
			root.querySelectorAll<HTMLAnchorElement>(`[data-chapter="${book.slug}/${book.chapters[n].slug}"]`).forEach((link) => {
				link.href = version.href;
				link.querySelector('[data-chapter-title]')!.textContent = version.title;
				const badge = link.querySelector<HTMLElement>('[data-lang-label]')!;
				badge.textContent = label ?? '';
				badge.hidden = !label;
			});
		});
	}
}
