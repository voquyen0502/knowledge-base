import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSearch, hitLang } from './search-engine.ts';
import type { SearchIndex } from './search-index.ts';

const index: SearchIndex = {
	books: ['AI Agents'],
	pages: [
		['AI Agents', '/books/ai/', 0, null],
		['Context Engineering', '/books/ai/en/ch01/', 0, 'en'],
		['Kỹ thuật ngữ cảnh', '/books/ai/vi/ch01/', 0, 'vi'],
	],
	sections: [
		[0, '', '', 'Giới thiệu sách về agent.'],
		[1, 'Tool calling', 'tool-calling', 'An agent decides which tool to call.'],
		[2, 'Gọi công cụ (tool calling)', 'goi-cong-cu', 'Agent quyết định gọi công cụ nào.'],
	],
};

test('an English term finds both versions of a chapter, each with its language; the book index page has none', () => {
	const { hits } = createSearch(index)('tool calling');
	assert.deepEqual(
		hits.map((hit) => [index.sections[hit.i][2], hitLang(index, hit)]).sort(),
		[
			['goi-cong-cu', 'vi'],
			['tool-calling', 'en'],
		],
	);
	const intro = createSearch(index)('giới thiệu').hits;
	assert.deepEqual(intro.map((hit) => hitLang(index, hit)), [undefined]);
});
