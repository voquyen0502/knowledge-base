// Reading progress, kept in localStorage (this device only). One record per chapter, keyed by URL
// path. Positions are fractions of the scrollable height (0–1), so they survive font/layout changes.

const STORAGE_KEY = 'book.progress.v1';

export interface ChapterProgress {
	/** Where the reader left off. */
	pos: number;
	/** Furthest point reached. */
	max: number;
	/** The end of the chapter has been on screen. */
	done: boolean;
	/** Last read, ms since epoch. */
	at: number;
}

export type ProgressStore = Record<string, ChapterProgress>;

/** Book data embedded in shelf/book pages: [href, title, minutes] per chapter. */
export interface BookData {
	slug: string;
	title: string;
	href: string;
	chapters: [string, string, number][];
}

export interface BookProgress {
	/** 0–1, weighted by chapter reading time. */
	fraction: number;
	remainingMinutes: number;
	started: boolean;
	finished: boolean;
	/** Most recently read chapter. */
	last?: { href: string; title: string; pos: number; at: number };
}

export function loadProgress(): ProgressStore {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as ProgressStore;
	} catch (error) {
		console.warn(`[progress] cannot read saved progress: ${error instanceof Error ? error.name : error}`);
		return {};
	}
}

export function saveChapterProgress(path: string, progress: ChapterProgress): void {
	const store = loadProgress();
	store[path] = progress;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
	} catch (error) {
		console.warn(`[progress] cannot save progress: ${error instanceof Error ? error.name : error}`);
	}
}

export const pathOf = (href: string) => new URL(href, location.href).pathname;

export function bookProgress(book: BookData, store: ProgressStore): BookProgress {
	let read = 0;
	let total = 0;
	let started = false;
	let last: BookProgress['last'];
	for (const [href, title, minutes] of book.chapters) {
		const chapter = store[pathOf(href)];
		total += minutes;
		if (!chapter) continue;
		started = true;
		read += minutes * (chapter.done ? 1 : chapter.max);
		if (!last || chapter.at > last.at) last = { href, title, pos: chapter.pos, at: chapter.at };
	}
	const fraction = total > 0 ? read / total : 0;
	const finished = book.chapters.length > 0 && book.chapters.every(([href]) => store[pathOf(href)]?.done);
	return { fraction, remainingMinutes: total - read, started, finished, last };
}

/** Where "continue" should lead: the last chapter, or the next one if it was finished. */
export function continueTarget(book: BookData, store: ProgressStore): { href: string; title: string } | undefined {
	const { last } = bookProgress(book, store);
	if (!last) return undefined;
	const n = book.chapters.findIndex(([href]) => href === last.href);
	const next = store[pathOf(last.href)]?.done ? book.chapters[n + 1] : undefined;
	const [href, title] = next ?? [last.href, last.title];
	// "?resume" jumps straight to the saved position (no prompt) when there is one.
	const resumable = store[pathOf(href)] && !store[pathOf(href)].done;
	return { href: resumable ? `${href}?resume` : href, title };
}
