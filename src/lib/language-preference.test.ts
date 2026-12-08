import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_KEY, readPreferredLang, writePreferredLang } from './language-preference.ts';

test('preferred language round-trips and ignores unknown values', () => {
	const map = new Map<string, string>();
	const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
	assert.equal(readPreferredLang(storage), undefined);
	writePreferredLang(storage, 'en');
	assert.equal(readPreferredLang(storage), 'en');
	map.set(LANGUAGE_KEY, 'fr');
	assert.equal(readPreferredLang(storage), undefined);
});
