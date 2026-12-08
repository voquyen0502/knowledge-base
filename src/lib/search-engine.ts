// Client-side search over the index from search-index.ts. Shared by the /search/ page and the
// header preview so both rank results identically.
//
// Matching works on whole syllables/words (Vietnamese is written one syllable per word), never on
// substrings, so "an" does not match "toàn". Typed diacritics are respected: "an toàn" only matches
// "an toàn"; "an toan" matches with or without diacritics. Only the last query word may match as a
// prefix (≥ 3 letters), for results while typing ("toke" → "token").
//
// Ranking: sections containing the query as a phrase (words adjacent) come first; sections with all
// words scattered come after. Within a tier, BM25 over the section text plus a heading boost.
import type { SearchIndex } from './search-index';

export type Hit = { i: number; score: number; book: number; phrase: boolean };
export type Matcher = (token: Token) => boolean;
export type Results = { terms: string[]; matchers: Matcher[]; hits: Hit[]; bookTotals: Map<number, number> };
type Token = { raw: string; fold: string };

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const MIN_PREFIX = 3;
const K1 = 1.2;
const B = 0.75;
const HEADING_BOOST = 2; // × idf, per query word found in the section heading
const PREFIX_WEIGHT = 0.5; // a prefix match counts half an exact one

/** Lowercase and strip Vietnamese diacritics so "ngu canh" matches "ngữ cảnh". */
export const fold = (s: string) =>
	s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const foldCache = new Map<string, string>();
function toToken(word: string): Token {
	const raw = word.normalize('NFC').toLowerCase();
	let folded = foldCache.get(raw);
	if (folded === undefined) foldCache.set(raw, (folded = fold(raw)));
	return { raw, fold: folded };
}

const tokenize = (text: string) => Array.from(text.matchAll(WORD), (m) => toToken(m[0]));

/** One matcher per query word; the last one also accepts a prefix. */
function buildMatchers(query: string): { terms: string[]; matchers: Matcher[]; exact: Matcher[] } {
	const words = tokenize(query);
	const accented = words.some((w) => w.raw !== w.fold);
	const key = (t: Token) => (accented ? t.raw : t.fold);
	const terms = words.map(key);
	const exact = terms.map((term): Matcher => (t) => key(t) === term);
	const matchers = terms.map((term, n): Matcher =>
		n === terms.length - 1 && term.length >= MIN_PREFIX ? (t) => key(t).startsWith(term) : exact[n]
	);
	return { terms, matchers, exact };
}

/** Number of places where the query words appear one after another. */
function countPhrase(tokens: Token[], matchers: Matcher[]): number {
	let count = 0;
	for (let j = 0; j + matchers.length <= tokens.length; j++) {
		if (matchers.every((m, k) => m(tokens[j + k]))) count++;
	}
	return count;
}

export function createSearch(index: SearchIndex): (query: string) => Results {
	const start = performance.now();
	const docs = index.sections.map(([, heading, , text]) => ({ heading: tokenize(heading), text: tokenize(text) }));
	const avgLength = docs.reduce((sum, d) => sum + d.text.length, 0) / Math.max(1, docs.length);
	console.info(`[search] tokenized ${docs.length} sections in ${Math.round(performance.now() - start)}ms`);

	return (query) => {
		const { terms, matchers, exact } = buildMatchers(query);
		const hits: Hit[] = [];
		const bookTotals = new Map<number, number>();
		if (terms.length === 0) return { terms, matchers, hits, bookTotals };

		// Pass 1: term frequencies per candidate section (every query word must occur).
		const candidates: { i: number; tf: number[]; inHeading: boolean[]; phrase: number; length: number }[] = [];
		const df = terms.map(() => 0);
		docs.forEach(({ heading, text }, i) => {
			const tf = terms.map(() => 0);
			for (const token of text) {
				matchers.forEach((m, n) => {
					if (m(token)) tf[n] += exact[n](token) ? 1 : PREFIX_WEIGHT;
				});
			}
			const inHeading = matchers.map((m) => heading.some(m));
			if (!tf.every((f, n) => f > 0 || inHeading[n])) return;
			tf.forEach((_, n) => df[n]++);
			const phrase = terms.length > 1 ? countPhrase(heading, matchers) + countPhrase(text, matchers) : 1;
			candidates.push({ i, tf, inHeading, phrase, length: text.length });
		});

		// Pass 2: BM25 + heading boost; phrase hits form the first tier.
		const idf = df.map((d) => Math.log(1 + (docs.length - d + 0.5) / (d + 0.5)));
		for (const { i, tf, inHeading, phrase, length } of candidates) {
			const norm = K1 * (1 - B + (B * length) / avgLength);
			let relevance = 0;
			tf.forEach((f, n) => {
				relevance += (idf[n] * f * (K1 + 1)) / (f + norm);
				if (inHeading[n]) relevance += HEADING_BOOST * idf[n];
			});
			if (terms.length > 1 && phrase > 0) {
				const phraseIdf = idf.reduce((a, b) => a + b, 0);
				relevance += (phraseIdf * phrase * (K1 + 1)) / (phrase + norm);
			}
			const isPhrase = phrase > 0;
			// Tier dominates: any phrase hit outranks any scattered hit.
			hits.push({ i, score: (isPhrase ? 1e6 : 0) + relevance, book: index.pages[index.sections[i][0]][2], phrase: isPhrase });
		}

		// Books in the order of their best hit; hits by score inside each book.
		hits.sort((a, b) => b.score - a.score);
		const bookRank = new Map<number, number>();
		for (const hit of hits) {
			if (!bookRank.has(hit.book)) bookRank.set(hit.book, bookRank.size);
			bookTotals.set(hit.book, (bookTotals.get(hit.book) ?? 0) + 1);
		}
		hits.sort((a, b) => bookRank.get(a.book)! - bookRank.get(b.book)! || b.score - a.score);
		return { terms, matchers, hits, bookTotals };
	};
}

/**
 * About `length` chars of `text` around the first phrase occurrence (else the first matched word),
 * with every matched word wrapped in <mark>.
 */
export function snippet(text: string, matchers: Matcher[], length = 260): DocumentFragment {
	const words = Array.from(text.matchAll(WORD), (m) => ({ from: m.index!, to: m.index! + m[0].length, token: toToken(m[0]) }));
	const marked = words.filter((w) => matchers.some((m) => m(w.token)));
	let anchor = marked[0]?.from ?? 0;
	for (let j = 0; matchers.length > 1 && j + matchers.length <= words.length; j++) {
		if (matchers.every((m, k) => m(words[j + k].token))) {
			anchor = words[j].from;
			break;
		}
	}
	let start = Math.max(0, anchor - Math.round(length * 0.3));
	if (start > 0) start = text.indexOf(' ', start) + 1 || start; // don't cut a word in half
	const end = Math.min(text.length, start + length);

	const out = document.createDocumentFragment();
	if (start > 0) out.append('…');
	let pos = start;
	for (const w of marked) {
		if (w.from < start || w.to > end) continue;
		out.append(text.slice(pos, w.from));
		const mark = document.createElement('mark');
		mark.textContent = text.slice(w.from, w.to);
		out.append(mark);
		pos = w.to;
	}
	out.append(text.slice(pos, end));
	if (end < text.length) out.append('…');
	return out;
}

/** Chapter label as shown in the sidebar: a book's own index page is "Giới thiệu". */
export const chapterLabel = (index: SearchIndex, hit: Hit) => {
	const chapter = index.pages[index.sections[hit.i][0]][0];
	return chapter === index.books[hit.book] ? 'Giới thiệu' : chapter;
};

/** Language of the chapter version a hit is in (shown as an EN/VI label); undefined for a book's own index page. */
export const hitLang = (index: SearchIndex, hit: Hit) => index.pages[index.sections[hit.i][0]][3] ?? undefined;

export const hitUrl = (index: SearchIndex, hit: Hit) => {
	const [pageIndex, , slug] = index.sections[hit.i];
	const url = index.pages[pageIndex][1];
	return slug ? `${url}#${slug}` : url;
};
