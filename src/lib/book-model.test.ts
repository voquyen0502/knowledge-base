import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBooks, type BookEntry } from './book-model.ts';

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
		book.chapters.map((chapter) => [chapter.id, chapter.title, chapter.href]),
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
		en.chapters.map((chapter) => chapter.minutes),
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
