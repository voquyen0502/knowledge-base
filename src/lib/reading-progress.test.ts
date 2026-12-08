import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookProgress, chapterIdOf, continueTarget, migrateProgress, migrateStoredProgress, readProgress, writeChapterProgress } from './reading-progress.ts';

/** In-memory stand-in for localStorage. */
const fakeStorage = (items: Record<string, string> = {}) => ({
	items,
	getItem: (key: string) => items[key] ?? null,
	setItem: (key: string, value: string) => void (items[key] = value),
});

const rec = (max: number, at: number, done = false) => ({ pos: max, max, done, at });
const chapters = ['release-it/ch01', 'release-it/ch02', 'the-mom-test/intro'];

test('a record keyed by an old chapter URL moves to the chapter id', () => {
	const store = { '/knowledge-base/books/release-it/ch01/': rec(0.5, 10) };
	assert.deepEqual(migrateProgress(store, chapters), { 'release-it/ch01': rec(0.5, 10) });
});

test('a record already keyed by chapter id stays as it is', () => {
	const store = { 'release-it/ch02': rec(0.2, 5, true) };
	assert.deepEqual(migrateProgress(store, chapters), store);
});

test('a record that matches no chapter is kept under its own key', () => {
	const store = { '/knowledge-base/books/release-it/gone/': rec(0.3, 1), '/knowledge-base/guides/x/': rec(1, 2) };
	assert.deepEqual(migrateProgress(store, chapters), store);
});

test('a record keyed by a versioned chapter URL (/books/<slug>/<lang>/<chapter>/) moves to the chapter id', () => {
	const store = { '/knowledge-base/books/the-mom-test/vi/intro/': rec(0.4, 3) };
	assert.deepEqual(migrateProgress(store, chapters), { 'the-mom-test/intro': rec(0.4, 3) });
});

test('two records of the same chapter merge: furthest point, done if either is, position of the latest', () => {
	const store = {
		'/knowledge-base/books/release-it/ch01/': { pos: 0.9, max: 0.9, done: true, at: 10 },
		'/knowledge-base/books/release-it/en/ch01/': { pos: 0.1, max: 0.2, done: false, at: 20 },
		'release-it/ch01': { pos: 0.15, max: 0.15, done: false, at: 15 },
	};
	assert.deepEqual(migrateProgress(store, chapters), {
		'release-it/ch01': { pos: 0.1, max: 0.9, done: true, at: 20 },
	});
});

test('the stored progress is migrated to the new key once; the old key is left as it was', () => {
	const old = JSON.stringify({ '/knowledge-base/books/release-it/ch01/': rec(0.5, 10) });
	const storage = fakeStorage({ 'book.progress.v1': old });
	migrateStoredProgress(storage, chapters);
	assert.deepEqual(JSON.parse(storage.items['book.progress.v2']), { 'release-it/ch01': rec(0.5, 10) });
	assert.equal(storage.items['book.progress.v1'], old);
});

test('once the new key exists, the old records are not migrated again', () => {
	const storage = fakeStorage({
		'book.progress.v1': JSON.stringify({ '/knowledge-base/books/release-it/ch01/': rec(0.5, 10) }),
		'book.progress.v2': JSON.stringify({ 'release-it/ch02': rec(0.1, 30) }),
	});
	migrateStoredProgress(storage, chapters);
	assert.deepEqual(JSON.parse(storage.items['book.progress.v2']), { 'release-it/ch02': rec(0.1, 30) });
});

test('old records that cannot be migrated are not lost: saving waits, and the next page tries again', (t) => {
	const warn = t.mock.method(console, 'warn', () => {});
	const storage = fakeStorage({ 'book.progress.v1': '{corrupt' });
	assert.deepEqual(readProgress(storage, chapters), {});
	writeChapterProgress(storage, chapters, 'release-it/ch02', rec(0.2, 40));
	assert.equal(storage.items['book.progress.v2'], undefined);
	assert.match(String(warn.mock.calls[0].arguments[0]), /SyntaxError/);
	assert.ok(warn.mock.calls.length >= 2);

	storage.items['book.progress.v1'] = JSON.stringify({ '/knowledge-base/books/release-it/ch01/': rec(0.5, 10) });
	writeChapterProgress(storage, chapters, 'release-it/ch02', rec(0.2, 40));
	assert.deepEqual(JSON.parse(storage.items['book.progress.v2']), {
		'release-it/ch01': rec(0.5, 10),
		'release-it/ch02': rec(0.2, 40),
	});
});

test('without old records nothing is written', () => {
	const storage = fakeStorage();
	migrateStoredProgress(storage, chapters);
	assert.deepEqual(storage.items, {});
});

test('book progress and "continue" count a chapter read in either language', () => {
	const book = {
		slug: 'release-it',
		title: 'Release It!',
		href: '/knowledge-base/books/release-it/',
		chapters: [
			['/knowledge-base/books/release-it/vi/ch01/', 'One', 10],
			['/knowledge-base/books/release-it/en/ch02/', 'Two', 30],
		] as [string, string, number][],
	};
	const store = { 'release-it/ch01': rec(1, 10, true), 'release-it/ch02': { pos: 0.5, max: 0.5, done: false, at: 20 } };
	const progress = bookProgress(book, store);
	assert.equal(progress.fraction, 25 / 40);
	assert.deepEqual(continueTarget(book, store), { href: '/knowledge-base/books/release-it/en/ch02/?resume', title: 'Two' });
});

test('chapter URLs of both languages share one chapter id; other paths have none', () => {
	assert.equal(chapterIdOf('/knowledge-base/books/release-it/en/ch01/'), 'release-it/ch01');
	assert.equal(chapterIdOf('/knowledge-base/books/release-it/vi/ch01/'), 'release-it/ch01');
	assert.equal(chapterIdOf('/knowledge-base/books/release-it/'), undefined);
	assert.equal(chapterIdOf('/knowledge-base/guides/intro/'), undefined);
});
