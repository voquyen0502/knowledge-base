// Reading progress, kept in localStorage (this device only). One record per chapter, keyed by chapter id
// (`<slug>/<chapter>`), so reading either language version counts for the chapter. Positions are fractions
// of the scrollable height (0–1), so they survive font/layout changes.
// Before the bilingual layout, records were keyed by chapter URL path under LEGACY_KEY; they are moved to
// STORAGE_KEY once, on the first page that lists the chapter ids (see migrateStoredProgress).

const STORAGE_KEY = 'book.progress.v2';
const LEGACY_KEY = 'book.progress.v1';
/** Element holding the JSON list of every chapter id, rendered by Sidebar.astro. */
const CHAPTER_IDS_ELEMENT = 'chapter-ids';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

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

const errorName = (error: unknown) => (error instanceof Error ? error.name : String(error));

/** Every chapter id, from the list Sidebar.astro renders; undefined on pages without it. */
const pageChapterIds = (): string[] | undefined => {
	const idsEl = document.getElementById(CHAPTER_IDS_ELEMENT);
	return idsEl ? (JSON.parse(idsEl.textContent!) as string[]) : undefined;
};

/**
 * The saved progress, after moving the old records to STORAGE_KEY if not done yet. `migrated` is false while old
 * records remain unmigrated (no chapter list, or they could not be read): STORAGE_KEY must then not be created,
 * or they would never be migrated.
 */
function readStore(storage: KeyValueStorage, chapterIds: string[] | undefined): { store: ProgressStore; migrated: boolean } {
	if (storage.getItem(STORAGE_KEY) === null && storage.getItem(LEGACY_KEY) !== null) {
		if (!chapterIds) {
			console.warn('[progress] old progress not migrated yet: no chapter list on this page');
			return { store: {}, migrated: false };
		}
		try {
			migrateStoredProgress(storage, chapterIds);
		} catch (error) {
			console.warn(`[progress] cannot migrate old progress (${errorName(error)}); kept to retry on the next page`);
			return { store: {}, migrated: false };
		}
	}
	try {
		return { store: JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as ProgressStore, migrated: true };
	} catch (error) {
		// Unreadable new records: start over (the next save replaces them), as before the migration existed.
		console.warn(`[progress] cannot read saved progress (${errorName(error)}); starting over`);
		return { store: {}, migrated: true };
	}
}

/** The saved progress (empty while old records are not migrated). */
export const readProgress = (storage: KeyValueStorage, chapterIds: string[] | undefined): ProgressStore =>
	readStore(storage, chapterIds).store;

/** Saves one chapter's progress; skipped, with a warning, while old records are not migrated. */
export function writeChapterProgress(
	storage: KeyValueStorage,
	chapterIds: string[] | undefined,
	chapterId: string,
	progress: ChapterProgress,
): void {
	const { store, migrated } = readStore(storage, chapterIds);
	if (!migrated) {
		console.warn('[progress] progress not saved: old progress is not migrated yet');
		return;
	}
	storage.setItem(STORAGE_KEY, JSON.stringify({ ...store, [chapterId]: progress }));
}

export function loadProgress(): ProgressStore {
	try {
		return readProgress(localStorage, pageChapterIds());
	} catch (error) {
		console.warn(`[progress] cannot read saved progress: ${errorName(error)}`);
		return {};
	}
}

/** Moves the records under LEGACY_KEY to STORAGE_KEY, re-keyed by chapter id; does nothing once STORAGE_KEY exists. */
export function migrateStoredProgress(storage: KeyValueStorage, chapterIds: string[]): void {
	const legacy = storage.getItem(LEGACY_KEY);
	if (storage.getItem(STORAGE_KEY) !== null || legacy === null) return;
	const migrated = migrateProgress(JSON.parse(legacy) as ProgressStore, chapterIds);
	storage.setItem(STORAGE_KEY, JSON.stringify(migrated));
	console.info(`[progress] migrated ${Object.keys(migrated).length} reading progress records to chapter ids`);
}

export function saveChapterProgress(chapterId: string, progress: ChapterProgress): void {
	try {
		writeChapterProgress(localStorage, pageChapterIds(), chapterId, progress);
	} catch (error) {
		console.warn(`[progress] cannot save progress: ${errorName(error)}`);
	}
}

/**
 * Records of `book.progress.v1` (keyed by chapter URL) re-keyed by chapter id (`<slug>/<chapter>`). Old URLs are
 * /books/<slug>/<chapter>/; a record whose key matches no chapter in `chapterIds` is kept under its own key.
 */
export function migrateProgress(store: ProgressStore, chapterIds: string[]): ProgressStore {
	const known = new Set(chapterIds);
	const migrated: ProgressStore = {};
	for (const [key, progress] of Object.entries(store)) {
		const id = known.has(key) ? key : (chapterIdOf(key) ?? key);
		const target = known.has(id) ? id : key;
		const other = migrated[target];
		migrated[target] = other ? mergeProgress(other, progress) : progress;
	}
	return migrated;
}

/** Two records of one chapter: the furthest point, done if either is, the position of the latest. */
function mergeProgress(a: ChapterProgress, b: ChapterProgress): ChapterProgress {
	const latest = b.at > a.at ? b : a;
	return { pos: latest.pos, max: Math.max(a.max, b.max), done: a.done || b.done, at: latest.at };
}

/**
 * Chapter id (`<slug>/<chapter>`) of a chapter URL path, /books/<slug>/<lang>/<chapter>/ (or the old
 * /books/<slug>/<chapter>/); undefined for other paths. Both language versions share the id.
 */
export function chapterIdOf(path: string): string | undefined {
	const match = /\/books\/([^/]+)\/(?:[^/]+\/)?([^/]+)\/?$/.exec(path);
	return match ? `${match[1]}/${match[2]}` : undefined;
}

/** The record of the chapter a chapter URL (either language version) belongs to. */
const recordOf = (store: ProgressStore, href: string): ChapterProgress | undefined => store[chapterIdOf(href) ?? href];

export function bookProgress(book: BookData, store: ProgressStore): BookProgress {
	let read = 0;
	let total = 0;
	let started = false;
	let last: BookProgress['last'];
	for (const [href, title, minutes] of book.chapters) {
		const chapter = recordOf(store, href);
		total += minutes;
		if (!chapter) continue;
		started = true;
		read += minutes * (chapter.done ? 1 : chapter.max);
		if (!last || chapter.at > last.at) last = { href, title, pos: chapter.pos, at: chapter.at };
	}
	const fraction = total > 0 ? read / total : 0;
	const finished = book.chapters.length > 0 && book.chapters.every(([href]) => recordOf(store, href)?.done);
	return { fraction, remainingMinutes: total - read, started, finished, last };
}

/** Where "continue" should lead: the last chapter, or the next one if it was finished. */
export function continueTarget(book: BookData, store: ProgressStore): { href: string; title: string } | undefined {
	const { last } = bookProgress(book, store);
	if (!last) return undefined;
	const n = book.chapters.findIndex(([href]) => href === last.href);
	const next = recordOf(store, last.href)?.done ? book.chapters[n + 1] : undefined;
	const [href, title] = next ?? [last.href, last.title];
	// "?resume" jumps straight to the saved position (no prompt) when there is one.
	const saved = recordOf(store, href);
	const resumable = saved && !saved.done;
	return { href: resumable ? `${href}?resume` : href, title };
}
