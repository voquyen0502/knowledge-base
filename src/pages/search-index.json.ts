// The full-text index as a standalone file for the header search preview. Built in plain JSON;
// scripts/encrypt.mjs then encrypts it in place with the site password (see search-index-loader.ts).
import type { APIRoute } from 'astro';
import { buildSearchIndex } from '../lib/search-index';

export const GET: APIRoute = async () => {
	const index = await buildSearchIndex(import.meta.env.BASE_URL.replace(/\/$/, ''));
	return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
};
