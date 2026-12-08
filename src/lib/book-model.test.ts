import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBooks, legacyRedirects, type BookEntry } from './book-model.ts';

const page = (id: string, title: string, extra: Partial<BookEntry['data']> = {}, body = ''): BookEntry => ({
	id,
	body,
	data: { title, sidebar: {}, ...extra },
});

test('books are ordered by book.order, then by title; unordered books go last', () => {
	const books = buildBooks(
		[
			page('books/zeta', 'Zeta', { book: {} }),
			page('books/beta', 'Beta', { book: { order: 2 } }),
			page('books/alpha', 'Alpha', { book: {} }),
			page('books/gamma', 'Gamma', { book: { order: 1 } }),
		],
		'/base',
	);
	assert.deepEqual(
		books.map((book) => book.slug),
		['gamma', 'beta', 'alpha', 'zeta'],
	);
	assert.equal(books[0].href, '/base/books/gamma/');
});

test('chapters are ordered by sidebar.order, then by id; unordered chapters go last', () => {
	const [book] = buildBooks(
		[
			page('books/b', 'Book', { book: {} }),
			page('books/b/z-appendix', 'Appendix'),
			page('books/b/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/b/a-notes', 'Notes'),
			page('books/b/ch01', 'One', { sidebar: { order: 1 } }),
			page('books/other', 'Other book', { book: {} }),
			page('guides/intro', 'Not a book'),
		],
		'',
	);
	assert.deepEqual(
		book.chapters.map(({ versions: { vi } }) => [vi?.id, vi?.title, vi?.href]),
		[
			['books/b/ch01', 'One', '/books/b/ch01/'],
			['books/b/ch02', 'Two', '/books/b/ch02/'],
			['books/b/a-notes', 'Notes', '/books/b/a-notes/'],
			['books/b/z-appendix', 'Appendix', '/books/b/z-appendix/'],
		],
	);
});

test('reading time uses the reading speed of the book language and skips code blocks', () => {
	const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
	const [en, vi] = buildBooks(
		[
			page('books/en-book', 'English', { book: { lang: 'en' } }),
			page('books/en-book/ch01', 'Ch', {}, words(2300)), // 230 wpm: 10 min
			page('books/en-book/ch02', 'Ch', {}, `${words(10)}\n\`\`\`\n${words(5000)}\n\`\`\`\n`), // at least 1 min
			page('books/vi-book', 'Vietnamese', { book: { lang: 'vi' } }),
			page('books/vi-book/ch01', 'Ch', {}, words(2300)), // 200 wpm: 11.5, rounds to 12 min
		],
		'',
	);
	assert.equal(en.lang, 'en');
	assert.deepEqual(
		en.chapters.map((chapter) => chapter.versions.en?.minutes),
		[10, 1],
	);
	assert.equal(en.minutes, 11);
	assert.equal(vi.lang, 'vi');
	assert.equal(vi.minutes, 12);
});

test('a book without `book` metadata is still listed, in Vietnamese, after ordered books', () => {
	const books = buildBooks(
		[
			page('books/bare', 'Bare'),
			page('books/bare/ch01', 'Ch', {}, Array.from({ length: 400 }, () => 'từ').join(' ')),
			page('books/ordered', 'Zzz', { book: { order: 1 } }),
		],
		'',
	);
	assert.deepEqual(
		books.map((book) => book.slug),
		['ordered', 'bare'],
	);
	assert.deepEqual(books[1].meta, {});
	assert.equal(books[1].lang, 'vi');
	assert.equal(books[1].minutes, 2);
});

test('a book in the en/ layout has chapters identified by slug, each with an `en` version', () => {
	const [book] = buildBooks(
		[
			page('books/r', 'Release', { book: {} }),
			page('books/r/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/r/en/ch01', 'One', { sidebar: { order: 1 } }),
		],
		'/base',
	);
	assert.deepEqual(book.languages, ['en']);
	assert.equal(book.lang, 'en');
	assert.deepEqual(
		book.chapters.map(({ slug, versions }) => [slug, Object.keys(versions), versions.en?.id, versions.en?.title, versions.en?.href]),
		[
			['ch01', ['en'], 'books/r/en/ch01', 'One', '/base/books/r/en/ch01/'],
			['ch02', ['en'], 'books/r/en/ch02', 'Two', '/base/books/r/en/ch02/'],
		],
	);
});

test('a book in the old flat layout has one version per chapter, in its declared language, at its old URL', () => {
	const [book] = buildBooks([page('books/m', 'Mom', { book: { lang: 'en' } }), page('books/m/ch01', 'One')], '');
	assert.deepEqual(book.languages, ['en']);
	assert.deepEqual(
		book.chapters.map(({ slug, versions }) => [slug, Object.keys(versions), versions.en?.href]),
		[['ch01', ['en'], '/books/m/ch01/']],
	);
});

test('old chapter URLs of en/-layout books redirect to the chapter version; old-layout books need no redirect', () => {
	const books = buildBooks(
		[
			page('books/r', 'Release', { book: { order: 1 } }),
			page('books/r/en/ch01', 'One'),
			page('books/m', 'Mom', { book: { lang: 'vi', order: 2 } }),
			page('books/m/ch01', 'Một'),
		],
		'/base',
	);
	assert.deepEqual(legacyRedirects(books), [{ book: 'r', chapter: 'ch01', to: '/base/books/r/en/ch01/' }]);
});
