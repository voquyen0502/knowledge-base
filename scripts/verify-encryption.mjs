// Fail if the encrypted build leaks book text.
//  1. Every dist/**/*.html except the public dist/index.html must be a StatiCrypt page.
//  2. dist/search-index.json must be encrypted (not JSON).
//  3. A plain-text sample from every book page must not appear in any text file of dist/.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const DIST = 'dist';
const CONTENT = join('src', 'content', 'docs', 'books');
const PUBLIC_PAGES = new Set(['index.html']);
const TEXT_FILE = /\.(html?|js|mjs|json|xml|txt|css)$/;
const SAMPLE = /[\p{L}][\p{L} ,]{38,}[\p{L}]/u;

const walk = (dir) =>
	readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
	);

const failures = [];
const distFiles = walk(DIST).filter((f) => TEXT_FILE.test(f));
const texts = new Map(distFiles.map((f) => [f, readFileSync(f, 'utf8')]));

let encrypted = 0;
for (const [file, text] of texts) {
	const rel = relative(DIST, file).split(sep).join('/');
	if (!rel.endsWith('.html') || PUBLIC_PAGES.has(rel)) continue;
	if (text.includes('staticryptConfig')) encrypted++;
	else failures.push(`not encrypted: ${rel}`);
}

if (texts.get(join(DIST, 'search-index.json'))?.trimStart().startsWith('{') !== false) {
	failures.push('search-index.json missing or not encrypted');
}

let samples = 0;
for (const page of walk(CONTENT).filter((f) => f.endsWith('.md'))) {
	const body = readFileSync(page, 'utf8').split('\n---\n').slice(1).join('\n');
	const longest = body.split('\n').sort((a, b) => b.length - a.length)[0] ?? '';
	const sample = longest.match(SAMPLE)?.[0];
	if (!sample) continue;
	samples++;
	for (const [file, text] of texts) {
		if (text.includes(sample)) failures.push(`plaintext of ${page} found in ${file}: "${sample}"`);
	}
}

console.log(`[verify-encryption] ${encrypted} encrypted pages, ${samples} text samples checked`);
if (failures.length) {
	console.error(failures.join('\n'));
	process.exit(1);
}
