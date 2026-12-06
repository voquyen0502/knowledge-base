// Loads /search-index.json in the browser. In production the file is StatiCrypt-encrypted
// (hex: HMAC-SHA256 ‖ IV ‖ AES-CBC ciphertext, see node_modules/staticrypt/lib/codec.js); it is
// decrypted with the hashed password StatiCrypt keeps in localStorage when "remember me" is ticked.
// Plain JSON (dev server, unencrypted build) is used as is.
import type { SearchIndex } from './search-index';

// Keys used by StatiCrypt's password template (lib/password_template.html).
export const PASSPHRASE_KEY = 'staticrypt_passphrase';
export const EXPIRATION_KEY = 'staticrypt_expiration';

export type IndexResult = { index: SearchIndex } | { error: 'locked' | 'failed' };

const hex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

async function decrypt(signed: string, hashedPassword: string): Promise<string | null> {
	const key = hex(hashedPassword);
	const [mac, encrypted] = [signed.slice(0, 64), signed.slice(64)];
	const hmacKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
	if (!(await crypto.subtle.verify('HMAC', hmacKey, hex(mac), new TextEncoder().encode(encrypted)))) return null;
	const aesKey = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['decrypt']);
	const plain = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: hex(encrypted.slice(0, 32)) }, aesKey, hex(encrypted.slice(32)));
	return new TextDecoder().decode(plain);
}

function rememberedPassword(): string | null {
	const expiration = Number(localStorage.getItem(EXPIRATION_KEY));
	if (expiration && Date.now() > expiration) return null;
	return localStorage.getItem(PASSPHRASE_KEY);
}

let pending: Promise<IndexResult> | undefined;

export function loadSearchIndex(url: string): Promise<IndexResult> {
	pending ??= (async (): Promise<IndexResult> => {
		const start = performance.now();
		try {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const body = (await response.text()).trim();
			let json: string | null = body;
			if (!body.startsWith('{')) {
				const password = rememberedPassword();
				if (!password) return { error: 'locked' };
				json = await decrypt(body, password);
				if (json === null) return { error: 'locked' }; // stale remembered password
			}
			const index: SearchIndex = JSON.parse(json);
			console.info(`[search] index loaded in ${Math.round(performance.now() - start)}ms`);
			return { index };
		} catch (error) {
			console.error(`[search] index load failed: ${error instanceof Error ? `${error.name}: ${error.message}` : error}`);
			return { error: 'failed' };
		}
	})();
	const current = pending;
	// Let a later attempt retry (e.g. after the user unlocks a page with "remember me").
	current.then((r) => { if ('error' in r && pending === current) pending = undefined; });
	return current;
}
