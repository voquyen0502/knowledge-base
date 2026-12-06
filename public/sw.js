// Service worker for offline reading. Scope: the site base (registered from Head.astro).
//  - Pages (navigations): network first, cached copy when offline or the network is too slow.
//  - /_astro/ files (content-hashed, never change): cache first.
//  - Other same-origin files (images, search index, scripts): cached copy now, refreshed in background.
// Book pages are StatiCrypt-encrypted HTML, so the cache only ever holds encrypted pages.
// "Lưu để đọc offline" on a book page fills the same caches (see OfflineButton.astro).

const PAGES = 'pages-v1';
const ASSETS = 'assets-v1';
const NETWORK_TIMEOUT_MS = 4000; // then fall back to the cached page, if any

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const keep = new Set([PAGES, ASSETS]);
			for (const name of await caches.keys()) if (!keep.has(name)) await caches.delete(name);
			await self.clients.claim();
		})()
	);
});

const scope = new URL(self.registration.scope);

function offlinePage() {
	const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đang offline</title><body style="font-family:system-ui,sans-serif;background:#242424;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:1.5rem">
<div><h1 style="font-size:1.25rem">Bạn đang offline</h1><p>Trang này chưa được lưu trên thiết bị.<br>Mở trang giới thiệu sách khi có mạng và chọn “Lưu để đọc offline”.</p>
<p><a style="color:#aac7ff" href="${scope.pathname}books/">Về tủ sách</a></p></div></body></html>`;
	return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function networkFirst(request) {
	const cache = await caches.open(PAGES);
	const key = request.url.split(/[?#]/)[0]; // ?resume etc. share the cached page
	const network = fetch(request).then(async (response) => {
		if (response.ok) await cache.put(key, response.clone());
		return response;
	});
	// If the timeout wins and the cache answers, a later network failure is expected: log, don't throw.
	network.catch((error) => console.warn(`[sw] background page refresh failed: ${error && error.name}`));
	const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
	try {
		const response = await Promise.race([network, timeout]);
		if (response) return response;
		return (await cache.match(key)) ?? (await network);
	} catch (error) {
		console.warn(`[sw] page fetch failed, serving cache: ${error && error.name}`);
		return (await cache.match(key)) ?? offlinePage();
	}
}

async function cacheFirst(request) {
	const cache = await caches.open(ASSETS);
	const cached = await cache.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) await cache.put(request, response.clone());
	return response;
}

async function staleWhileRevalidate(event) {
	const cache = await caches.open(ASSETS);
	const cached = await cache.match(event.request);
	const refresh = fetch(event.request)
		.then(async (response) => {
			if (response.ok) await cache.put(event.request, response.clone());
			return response;
		})
		.catch((error) => {
			console.warn(`[sw] refresh failed for ${new URL(event.request.url).pathname}: ${error && error.name}`);
			return undefined;
		});
	if (cached) {
		event.waitUntil(refresh);
		return cached;
	}
	return (await refresh) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
	if (request.mode === 'navigate') event.respondWith(networkFirst(request));
	else if (url.pathname.startsWith(`${scope.pathname}_astro/`)) event.respondWith(cacheFirst(request));
	else event.respondWith(staleWhileRevalidate(event));
});
