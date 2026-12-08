import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBooks, chapterList, chapterNeighbours, languagesLabel, legacyRedirects, printEditions, type BookEntry } from './book-model.ts';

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

test('chapters are ordered by sidebar.order, then by slug; unordered chapters go last', () => {
	const [book] = buildBooks(
		[
			page('books/b', 'Book', { book: {} }),
			page('books/b/en/z-appendix', 'Appendix'),
			page('books/b/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/b/en/a-notes', 'Notes'),
			page('books/b/en/ch01', 'One', { sidebar: { order: 1 } }),
			page('books/other', 'Other book', { book: {} }),
			page('guides/intro', 'Not a book'),
		],
		'',
	);
	assert.deepEqual(
		book.chapters.map(({ versions: { en } }) => [en?.id, en?.title, en?.href]),
		[
			['books/b/en/ch01', 'One', '/books/b/en/ch01/'],
			['books/b/en/ch02', 'Two', '/books/b/en/ch02/'],
			['books/b/en/a-notes', 'Notes', '/books/b/en/a-notes/'],
			['books/b/en/z-appendix', 'Appendix', '/books/b/en/z-appendix/'],
		],
	);
});

test('reading time uses the reading speed of the version language and skips code blocks', () => {
	const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
	const [en, vi] = buildBooks(
		[
			page('books/en-book', 'English', { book: { order: 1 } }),
			page('books/en-book/en/ch01', 'Ch', {}, words(2300)), // 230 wpm: 10 min
			page('books/en-book/en/ch02', 'Ch', {}, `${words(10)}\n\`\`\`\n${words(5000)}\n\`\`\`\n`), // at least 1 min
			page('books/vi-book', 'Vietnamese', { book: { order: 2 } }),
			page('books/vi-book/vi/ch01', 'Ch', {}, words(2300)), // 200 wpm: 11.5, rounds to 12 min
		],
		'',
	);
	assert.deepEqual(
		en.chapters.map((chapter) => chapter.versions.en?.minutes),
		[10, 1],
	);
	assert.equal(en.minutes, 11);
	assert.equal(vi.minutes, 12);
});

test('a book without `book` metadata is still listed, after ordered books', () => {
	const books = buildBooks(
		[
			page('books/bare', 'Bare'),
			page('books/bare/vi/ch01', 'Ch', {}, Array.from({ length: 400 }, () => 'từ').join(' ')),
			page('books/ordered', 'Zzz', { book: { order: 1 } }),
		],
		'',
	);
	assert.deepEqual(
		books.map((book) => book.slug),
		['ordered', 'bare'],
	);
	assert.deepEqual(books[1].meta, {});
	assert.equal(books[1].minutes, 2);
});

test('a chapter is identified by its file name across en/ and vi/; the en/ order wins', () => {
	const [book] = buildBooks(
		[
			page('books/r', 'Release', { book: {} }),
			page('books/r/vi/ch02', 'Hai', { sidebar: { order: 1 } }),
			page('books/r/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/r/en/ch01', 'One', { sidebar: { order: 1 } }),
		],
		'/base',
	);
	assert.deepEqual(
		book.chapters.map(({ slug, versions }) => [slug, versions.en?.href, versions.vi?.href]),
		[
			['ch01', '/base/books/r/en/ch01/', undefined],
			['ch02', '/base/books/r/en/ch02/', '/base/books/r/vi/ch02/'],
		],
	);
});

test('pages outside en/ and vi/ are not chapters', () => {
	const [book] = buildBooks(
		[page('books/m', 'Mom', { book: {} }), page('books/m/ch01', 'Flat'), page('books/m/notes/x', 'Nested'), page('books/m/en/ch01', 'One')],
		'',
	);
	assert.deepEqual(
		book.chapters.map(({ slug, versions }) => [slug, Object.keys(versions)]),
		[['ch01', ['en']]],
	);
});

test('every old chapter URL redirects to the default version of the chapter', () => {
	const books = buildBooks(
		[
			page('books/r', 'Release', { book: { order: 1 } }),
			page('books/r/en/ch01', 'One'),
			page('books/r/en/ch02', 'Two'),
			page('books/r/vi/ch02', 'Hai'),
			page('books/m', 'Mom', { book: { order: 2 } }),
			page('books/m/vi/ch01', 'Một'),
		],
		'/base',
	);
	assert.deepEqual(legacyRedirects(books), [
		{ book: 'r', chapter: 'ch01', to: '/base/books/r/en/ch01/' },
		{ book: 'r', chapter: 'ch02', to: '/base/books/r/vi/ch02/' },
		{ book: 'm', chapter: 'ch01', to: '/base/books/m/vi/ch01/' },
	]);
});

test("a book's languages follow from the versions present, and so does its shelf label", () => {
	const books = buildBooks(
		[
			page('books/a-en', 'A', { book: { order: 1 } }),
			page('books/a-en/en/ch01', 'One'),
			page('books/b-vi', 'B', { book: { order: 2 } }),
			page('books/b-vi/vi/ch01', 'Một'),
			page('books/c-both', 'C', { book: { order: 3 } }),
			page('books/c-both/en/ch01', 'One'),
			page('books/c-both/en/ch02', 'Two'),
			page('books/c-both/vi/ch01', 'Một'),
		],
		'',
	);
	assert.deepEqual(
		books.map((book) => [book.slug, book.languages, book.lang, languagesLabel(book.languages)]),
		[
			['a-en', ['en'], 'en', 'Tiếng Anh'],
			['b-vi', ['vi'], 'vi', 'Tiếng Việt'],
			['c-both', ['en', 'vi'], 'vi', 'Tiếng Anh · Tiếng Việt'],
		],
	);
});

test('each version counts its headings, skipping code blocks', () => {
	const [book] = buildBooks(
		[
			page('books/h', 'H', { book: {} }),
			page('books/h/en/ch01', 'One', {}, '## A\ntext #not\n```\n# comment\n```\n### B\n####### seven\n#hashtag\n'),
		],
		'',
	);
	assert.equal(book.chapters[0].versions.en?.headings, 2);
});

test('a partly translated book pairs translated chapters and keeps the rest in en only', () => {
	const [book] = buildBooks(
		[
			page('books/p', 'P', { book: {} }),
			page('books/p/en/ch01', 'One', { sidebar: { order: 1 } }, '## A\n## B\n'),
			page('books/p/vi/ch01', 'Một', { sidebar: { order: 1 } }, '## A\n## B\n'),
			page('books/p/en/ch02', 'Two', { sidebar: { order: 2 } }, '## A\n'),
		],
		'',
	);
	assert.deepEqual(
		book.chapters.map(({ slug, versions }) => [slug, Object.keys(versions).sort(), versions.en?.headings, versions.vi?.headings]),
		[
			['ch01', ['en', 'vi'], 2, 2],
			['ch02', ['en'], 1, undefined],
		],
	);
	assert.deepEqual(book.languages, ['en', 'vi']);
	assert.equal(book.lang, 'vi');
});

test('two versions of a chapter with different heading counts fail the build', () => {
	assert.throws(
		() =>
			buildBooks(
				[
					page('books/x', 'X', { book: {} }),
					page('books/x/en/ch01', 'One', {}, '## A\n## B\n'),
					page('books/x/vi/ch01', 'Một', {}, '## A\n'),
				],
				'',
			),
		/x\/ch01.*en has 2 headings.*vi has 1/,
	);
});

test('print editions: vi at /print/ with en fallback per chapter, the Original at /en/print/ with vi fallback', () => {
	const [mixed, enOnly, viOnly] = buildBooks(
		[
			page('books/a', 'A', { book: { order: 1 } }),
			page('books/a/en/ch01', 'One', { sidebar: { order: 1 } }),
			page('books/a/vi/ch01', 'Một', { sidebar: { order: 1 } }),
			page('books/a/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/a/vi/ch03', 'Ba', { sidebar: { order: 3 } }),
			page('books/b', 'B', { book: { order: 2 } }),
			page('books/b/en/ch01', 'One'),
			page('books/c', 'C', { book: { order: 3 } }),
			page('books/c/vi/ch01', 'Một'),
		],
		'/base',
	);
	const show = (book: typeof mixed) => printEditions(book).map(({ lang, href, chapters }) => [lang, href, chapters.map((c) => c.id)]);
	assert.deepEqual(show(mixed), [
		['vi', '/base/books/a/print/', ['books/a/vi/ch01', 'books/a/en/ch02', 'books/a/vi/ch03']],
		['en', '/base/books/a/en/print/', ['books/a/en/ch01', 'books/a/en/ch02', 'books/a/vi/ch03']],
	]);
	assert.deepEqual(show(enOnly), [
		['vi', '/base/books/b/print/', ['books/b/en/ch01']],
		['en', '/base/books/b/en/print/', ['books/b/en/ch01']],
	]);
	assert.deepEqual(show(viOnly), [['vi', '/base/books/c/print/', ['books/c/vi/ch01']]]);
});

const partlyTranslated = () =>
	buildBooks(
		[
			page('books/b', 'Book', { book: {} }),
			page('books/b/en/ch01', 'One', { sidebar: { order: 1 } }),
			page('books/b/vi/ch01', 'Một', { sidebar: { order: 1 } }),
			page('books/b/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/b/vi/ch03', 'Ba', { sidebar: { order: 3 } }),
		],
		'',
	)[0];
const listed = (items: ReturnType<typeof chapterList>) =>
	items.map(({ version, label }) => [version.href, version.title, label]);

test('the vi chapter list shows untranslated chapters in en, labelled "EN"', () => {
	assert.deepEqual(listed(chapterList(partlyTranslated(), 'vi')), [
		['/books/b/vi/ch01/', 'Một', undefined],
		['/books/b/en/ch02/', 'Two', 'EN'],
		['/books/b/vi/ch03/', 'Ba', undefined],
	]);
});

test('the en chapter list shows chapters without an en version in vi, labelled "VI"', () => {
	assert.deepEqual(listed(chapterList(partlyTranslated(), 'en')), [
		['/books/b/en/ch01/', 'One', undefined],
		['/books/b/en/ch02/', 'Two', undefined],
		['/books/b/vi/ch03/', 'Ba', 'VI'],
	]);
});

test('without a chosen language, chapters open in vi when translated, else en, labelled like the vi list', () => {
	assert.deepEqual(listed(chapterList(partlyTranslated(), undefined)), [
		['/books/b/vi/ch01/', 'Một', undefined],
		['/books/b/en/ch02/', 'Two', 'EN'],
		['/books/b/vi/ch03/', 'Ba', undefined],
	]);
});

test('a book only in en lists its en chapters without labels, whatever language was chosen', () => {
	const [book] = buildBooks(
		[page('books/e', 'E', { book: {} }), page('books/e/en/ch01', 'One'), page('books/e/en/ch02', 'Two')],
		'',
	);
	for (const lang of ['vi', 'en', undefined] as const)
		assert.deepEqual(listed(chapterList(book, lang)), [
			['/books/e/en/ch01/', 'One', undefined],
			['/books/e/en/ch02/', 'Two', undefined],
		]);
});

test('chapter list entries carry the chapter slug', () => {
	assert.deepEqual(
		chapterList(partlyTranslated(), 'en').map((item) => item.slug),
		['ch01', 'ch02', 'ch03'],
	);
});

const shelfOfTwo = () =>
	buildBooks(
		[
			page('books/b', 'Book', { book: { order: 1 } }),
			page('books/b/en/ch01', 'One', { sidebar: { order: 1 } }),
			page('books/b/vi/ch01', 'Một', { sidebar: { order: 1 } }),
			page('books/b/en/ch02', 'Two', { sidebar: { order: 2 } }),
			page('books/b/vi/ch03', 'Ba', { sidebar: { order: 3 } }),
			page('books/c', 'Next book', { book: { order: 2 } }),
			page('books/c/vi/ch01', 'Chương 1'),
		],
		'',
	);
const neighbours = (id: string) => {
	const links = chapterNeighbours(shelfOfTwo(), id);
	return links && [links.prev?.href, links.next?.href];
};

test("prev/next of a chapter follow the chapter list in the page's language, labelled fallbacks included", () => {
	assert.deepEqual(neighbours('books/b/en/ch02'), ['/books/b/en/ch01/', '/books/b/vi/ch03/']);
	assert.deepEqual(neighbours('books/b/vi/ch01'), ['/books/b/', '/books/b/en/ch02/']);
	assert.equal(chapterNeighbours(shelfOfTwo(), 'books/b/en/ch02')?.next?.label, 'Ba');
});

test("prev of a book's first chapter is the book page; next of its last chapter is the next book's page, none after the last book", () => {
	assert.deepEqual(neighbours('books/b/en/ch01'), ['/books/b/', '/books/b/en/ch02/']);
	assert.deepEqual(chapterNeighbours(shelfOfTwo(), 'books/b/vi/ch03')?.next, { href: '/books/c/', label: 'Next book' });
	assert.deepEqual(neighbours('books/c/vi/ch01'), ['/books/c/', undefined]);
});

test('pages that are not chapters get no computed prev/next', () => {
	assert.equal(chapterNeighbours(shelfOfTwo(), 'books/b'), undefined);
	assert.equal(chapterNeighbours(shelfOfTwo(), 'books'), undefined);
});
