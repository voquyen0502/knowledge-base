// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import starlight from '@astrojs/starlight';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkStripHeadingAttrs from './src/plugins/remark-strip-heading-attrs.mjs';

const BASE = '/knowledge-base';

export default defineConfig({
	site: 'https://voquyen0502.github.io',
	base: BASE,
	// Same families/weights as the MkDocs theme (docs/stylesheets/book-theme.css), self-hosted at
	// build time with metric-adjusted fallbacks.
	fonts: [
		{
			provider: fontProviders.fontsource(),
			name: 'Newsreader',
			cssVariable: '--font-newsreader',
			weights: ['400 600'],
			styles: ['normal', 'italic'],
			subsets: ['latin', 'vietnamese'],
			fallbacks: ['Georgia', 'serif'],
		},
		{
			provider: fontProviders.fontsource(),
			name: 'Literata',
			cssVariable: '--font-literata',
			weights: ['400 600'],
			styles: ['normal', 'italic'],
			subsets: ['latin', 'vietnamese'],
			fallbacks: ['Georgia', 'Cambria', 'serif'],
		},
		{
			provider: fontProviders.fontsource(),
			name: 'Manrope',
			cssVariable: '--font-manrope',
			weights: ['500 800'],
			styles: ['normal'],
			subsets: ['latin', 'vietnamese'],
			fallbacks: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
		},
		{
			provider: fontProviders.fontsource(),
			name: 'JetBrains Mono',
			cssVariable: '--font-jetbrains-mono',
			weights: ['400 500'],
			styles: ['normal'],
			subsets: ['latin', 'vietnamese'],
			fallbacks: ['SFMono-Regular', 'Consolas', 'monospace'],
		},
		// Printed books only (src/pages/books/[slug]/print.astro): the text font of the LaTeX PDFs.
		{
			provider: fontProviders.local(),
			name: 'TeX Gyre Termes X',
			cssVariable: '--font-termes',
			fallbacks: ['Times New Roman', 'Times', 'serif'],
			options: {
				variants: [
					{ weight: 400, style: 'normal', src: ['./src/assets/fonts/tex-gyre-termes-x/TeXGyreTermesX-Regular.otf'] },
					{ weight: 700, style: 'normal', src: ['./src/assets/fonts/tex-gyre-termes-x/TeXGyreTermesX-Bold.otf'] },
					{ weight: 400, style: 'italic', src: ['./src/assets/fonts/tex-gyre-termes-x/TeXGyreTermesX-Italic.otf'] },
					{ weight: 700, style: 'italic', src: ['./src/assets/fonts/tex-gyre-termes-x/TeXGyreTermesX-BoldItalic.otf'] },
				],
			},
		},
	],
	markdown: {
		// Math is rendered to HTML at build time; no client-side JS.
		processor: unified({
			remarkPlugins: [remarkMath, remarkStripHeadingAttrs],
			// Vietnamese inside \text{…} renders fine but is not LaTeX ASCII ("unknownSymbol"); other
			// LaTeX-compatibility issues still warn.
			rehypePlugins: [[rehypeKatex, { strict: (code) => (code === 'unknownSymbol' ? 'ignore' : 'warn') }]],
		}),
	},
	integrations: [
		// Starlight adds @astrojs/sitemap unless one is present. This empty stand-in keeps it out: a
		// sitemap would publish the URL of every encrypted chapter.
		{ name: '@astrojs/sitemap', hooks: {} },
		starlight({
			title: 'Engineering Wiki',
			description: 'Personal Technical Knowledge Base & System Architecture Notes',
			logo: { src: './src/assets/logo.svg' },
			defaultLocale: 'root',
			locales: { root: { label: 'Tiếng Việt', lang: 'vi' } },
			// Pagefind writes a plaintext search index that StatiCrypt cannot protect.
			pagefind: false,
			components: {
				Head: './src/components/Head.astro',
				Sidebar: './src/components/Sidebar.astro',
				TableOfContents: './src/components/TableOfContents.astro',
				MobileTableOfContents: './src/components/MobileTableOfContents.astro',
				MarkdownContent: './src/components/MarkdownContent.astro',
				ThemeSelect: './src/components/ThemeSelect.astro',
				Search: './src/components/Search.astro',
			},
			// Prev/next links of chapter pages follow the chapter list of the page's language.
			routeMiddleware: './src/route-data.ts',
			lastUpdated: true,
			// Code blocks styled like the MkDocs theme (`.md-typeset pre`).
			expressiveCode: {
				styleOverrides: {
					borderRadius: '4px',
					borderColor: 'var(--book-line)',
					codeBackground: 'var(--book-surface)',
					codeFontFamily: 'var(--font-jetbrains-mono)',
					codeFontSize: 'calc(0.7 * var(--md-rem))',
					codeLineHeight: '1.7',
					codePaddingBlock: '22px',
					codePaddingInline: '24px',
					frames: { frameBoxShadowCssValue: 'none' },
				},
			},
			customCss: ['katex/dist/katex.min.css', './src/styles/book.css'],
			// Render-blocking on purpose: registers the `pagereveal` listener before first paint.
			head: [
				{ tag: 'script', attrs: { src: `${BASE}/swipe-nav.js` } },
				// A private library: keep search engines out (encrypted pages get the same tag in encrypt.mjs).
				{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } },
			],
			// Every folder in books/ becomes a book group; Sidebar.astro shows the title from its index.md.
			sidebar: [{ label: 'Tủ sách', items: [{ autogenerate: { directory: 'books', collapsed: true } }] }],
		}),
	],
});
