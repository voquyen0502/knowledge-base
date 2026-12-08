import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_KEY, readPreferredLang, versionFor, writePreferredLang } from './language-preference.ts';
import type { Chapter } from './book-model.ts';

const version = (lang: 'en' | 'vi') => ({ id: `books/b/${lang}/c`, lang, title: lang, href: `/books/b/${lang}/c/`, minutes: 1, headings: 0 });
const both: Chapter = { slug: 'c', versions: { en: version('en'), vi: version('vi') } } as Chapter;
const enOnly: Chapter = { slug: 'c', versions: { en: version('en') } } as Chapter;
const viOnly: Chapter = { slug: 'c', versions: { vi: version('vi') } } as Chapter;

test('preferred language round-trips and ignores unknown values', () => {
	const map = new Map<string, string>();
	const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
	assert.equal(readPreferredLang(storage), undefined);
	writePreferredLang(storage, 'en');
	assert.equal(readPreferredLang(storage), 'en');
	map.set(LANGUAGE_KEY, 'fr');
	assert.equal(readPreferredLang(storage), undefined);
});

test('versionFor uses the preferred language when present, else vi, else en', () => {
	assert.equal(versionFor(both, 'en').lang, 'en');
	assert.equal(versionFor(both, undefined).lang, 'vi');
	assert.equal(versionFor(enOnly, 'vi').lang, 'en');
	assert.equal(versionFor(viOnly, 'en').lang, 'vi');
});
