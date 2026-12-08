// Starlight route data middleware (astro.config.mjs `routeMiddleware`). Starlight's prev/next links follow its
// own flattened sidebar, which holds both the en/ and vi/ chapters of a book; on chapter pages they follow the
// chapter list of the page's language instead, like the sidebar shows it (book-model's chapterNeighbours).
// Starlight's Pagination component still renders them, so public/swipe-nav.js finds `.pagination-links a[rel]`.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { chapterNeighbours, type PageLink } from './lib/book-model';
import { getBooks } from './lib/books';

const sidebarLink = (link: PageLink | undefined) =>
	link && { type: 'link' as const, label: link.label, href: link.href, isCurrent: false, badge: undefined, attrs: {} };

export const onRequest = defineRouteMiddleware(async (context) => {
	const route = context.locals.starlightRoute;
	const id = route.id.replace(/\/$/, '');
	if (!id.startsWith('books/')) return;
	const links = chapterNeighbours(await getBooks(), id);
	if (links) route.pagination = { prev: sidebarLink(links.prev), next: sidebarLink(links.next) };
});
