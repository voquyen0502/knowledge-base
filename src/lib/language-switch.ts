// EN/VI button (src/components/LanguageSwitch.astro): keeps the reading position across the versions of a
// chapter by the index of the heading being read. Both versions have the same headings (book-model.ts).

/** Query parameter carrying the heading index to the other version. */
export const HEADING_PARAM = 'heading';

/**
 * The chapter's own headings in the page: what the model counts (Markdown headings outside code), rendered
 * inside the content area, less the "Footnotes" heading the Markdown renderer adds. scripts/verify-site.mjs
 * checks that both versions of every chapter have as many.
 */
export const CONTENT_HEADINGS = '.sl-markdown-content :is(h1, h2, h3, h4, h5, h6):not(#footnote-label)';

/** URL of the other version, opened at the heading with this index (or at the top). */
export function switchHref(href: string, headingIndex: number | undefined): string {
	return headingIndex === undefined ? href : `${href}?${HEADING_PARAM}=${headingIndex}`;
}

/**
 * Index of the heading being read: the last one whose top (relative to the viewport, document order) is at or
 * above the reading line; undefined above the first heading.
 */
export function headingIndexAt(tops: number[], line: number): number | undefined {
	const index = tops.findLastIndex((top) => top <= line);
	return index === -1 ? undefined : index;
}

/** The heading index a switch opened this page at (location.search), if any. */
export function headingFromSearch(search: string): number | undefined {
	const value = new URLSearchParams(search).get(HEADING_PARAM);
	return value !== null && /^\d+$/.test(value) ? Number(value) : undefined;
}
