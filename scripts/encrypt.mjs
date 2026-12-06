// Encrypt the built site in place with StatiCrypt: book pages, 404 and the search page (which embeds
// the full-text index), plus dist/search-index.json for the header preview. dist/index.html (public
// home page) stays plain.
// Requires STATICRYPT_PASSWORD; the salt is fixed in .staticrypt.json so "Remember me" survives deploys.
// (From WSL with a Windows Node, pass the variable through: export WSLENV=STATICRYPT_PASSWORD.)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

if (!process.env.STATICRYPT_PASSWORD) {
	console.error('[encrypt] STATICRYPT_PASSWORD is not set');
	process.exit(1);
}

const STATICRYPT = join('node_modules', 'staticrypt');
const WORK = join('node_modules', '.cache', 'staticrypt');
const TEMPLATE = join(WORK, 'template.html');

// Default template + opt-in to cross-document view transitions so page turns stay animated, and the
// robots noindex tag every site page carries (the encrypted page's own <head> is hidden until unlocked).
mkdirSync(WORK, { recursive: true });
const template = readFileSync(join(STATICRYPT, 'lib', 'password_template.html'), 'utf8');
for (const tag of ['<style>', '<meta charset="utf-8" />']) {
	if (!template.includes(tag)) throw new Error(`[encrypt] StatiCrypt template has no ${tag} tag`);
}
writeFileSync(
	TEMPLATE,
	template
		.replace('<style>', '<style>@view-transition { navigation: auto; }')
		.replace('<meta charset="utf-8" />', '<meta charset="utf-8" />\n        <meta name="robots" content="noindex, nofollow" />')
);

const start = Date.now();
execFileSync(
	process.execPath,
	[
		join(STATICRYPT, 'cli', 'index.js'),
		join('dist', 'books'),
		join('dist', '404.html'),
		join('dist', 'search'), // embeds the full-text index
		'-r', '-d', 'dist',
		'--config', '.staticrypt.json',
		'--remember', '30',
		'--short',
		'--template', TEMPLATE,
		'--template-title', 'Tài liệu bảo mật',
		'--template-instructions', 'Kho tri thức này được bảo vệ. Vui lòng nhập mật khẩu để mở khóa.',
		'--template-placeholder', 'Nhập mật khẩu truy cập...',
		'--template-button', 'MỞ KHÓA',
		'--template-remember', 'Ghi nhớ trên thiết bị này',
		'--template-error', 'Sai mật khẩu!',
		'--template-color-primary', '#4a6741',
		'--template-color-secondary', '#fafaf8',
	],
	{ stdio: 'inherit' }
);
// The header preview's index: same password + salt, same format StatiCrypt uses for pages
// (HMAC ‖ IV ‖ AES-CBC, hex), so the browser decrypts it with the remembered key.
const require = createRequire(import.meta.url);
const codec = require('staticrypt/lib/codec.js').init(require('staticrypt/lib/cryptoEngine.js'));
const INDEX = join('dist', 'search-index.json');
const { salt } = JSON.parse(readFileSync('.staticrypt.json', 'utf8'));
writeFileSync(INDEX, await codec.encode(readFileSync(INDEX, 'utf8'), process.env.STATICRYPT_PASSWORD, salt));

console.log(`[encrypt] done in ${((Date.now() - start) / 1000).toFixed(1)}s`);
