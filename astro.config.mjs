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
	],
	markdown: {
		// Math is rendered to HTML at build time; no client-side JS.
		processor: unified({ remarkPlugins: [remarkMath, remarkStripHeadingAttrs], rehypePlugins: [rehypeKatex] }),
	},
	integrations: [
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
				ThemeSelect: './src/components/ThemeSelect.astro',
				Search: './src/components/Search.astro',
			},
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
			head: [{ tag: 'script', attrs: { src: `${BASE}/swipe-nav.js` } }],
			sidebar: [
				{
					label: 'Tủ sách',
					items: [
						{ label: 'Giới thiệu', link: '/books/' },
						{
							label: 'AI Agents in Depth',
							collapsed: true,
							items: [{ autogenerate: { directory: 'books/ai-agents-in-depth' } }],
						},
						{
							label: 'A Philosophy of Software Design',
							collapsed: true,
							items: [{ autogenerate: { directory: 'books/a-philosophy-of-software-design' } }],
						},
						{
							label: 'The Mom Test',
							collapsed: true,
							items: [{ autogenerate: { directory: 'books/the-mom-test' } }],
						},
						{
							label: 'Release It!',
							collapsed: true,
							items: [{ autogenerate: { directory: 'books/release-it' } }],
						},
					],
				},
			],
		}),
	],
});
