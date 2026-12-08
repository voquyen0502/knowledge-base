import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headingFromSearch, headingIndexAt, switchHref } from './language-switch.ts';

test('switchHref carries the heading index to the other version, or opens it at the top', () => {
	assert.equal(switchHref('/kb/books/b/vi/c/', 3), '/kb/books/b/vi/c/?heading=3');
	assert.equal(switchHref('/kb/books/b/vi/c/', 0), '/kb/books/b/vi/c/?heading=0');
	assert.equal(switchHref('/kb/books/b/vi/c/', undefined), '/kb/books/b/vi/c/');
});

test('headingFromSearch reads the index switchHref wrote, and ignores anything else', () => {
	assert.equal(headingFromSearch(new URL(switchHref('https://x/c/', 7)).search), 7);
	assert.equal(headingFromSearch('?resume&heading=0'), 0);
	assert.equal(headingFromSearch(''), undefined);
	assert.equal(headingFromSearch('?heading='), undefined);
	assert.equal(headingFromSearch('?heading=-1'), undefined);
	assert.equal(headingFromSearch('?heading=2.5'), undefined);
	assert.equal(headingFromSearch('?heading=abc'), undefined);
});

test('headingIndexAt picks the last heading at or above the reading line', () => {
	// Heading tops relative to the viewport, in document order; the reading line is 80px down.
	assert.equal(headingIndexAt([-900, -300, 40, 600], 80), 2);
	assert.equal(headingIndexAt([-900, -300, 80, 600], 80), 2, 'a heading exactly on the line is being read');
	assert.equal(headingIndexAt([-900, -300, 81, 600], 80), 1);
	assert.equal(headingIndexAt([-900, -300], 80), 1, 'past the last heading');
	assert.equal(headingIndexAt([200, 600], 80), undefined, 'above the first heading: the top of the chapter');
	assert.equal(headingIndexAt([], 80), undefined);
});
