import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';
import { docsSchema, i18nSchema } from '@astrojs/starlight/schema';

export const collections = {
	// UI string overrides on top of Starlight's Vietnamese translation (src/content/i18n/vi.json).
	i18n: defineCollection({ loader: i18nLoader(), schema: i18nSchema() }),
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({
			// Book metadata, set in the frontmatter of each book's index.md (src/content/docs/books/<slug>/index.md).
			extend: ({ image }) =>
				z.object({
					book: z
						.object({
							author: z.string().optional(),
							year: z.number().int().optional(),
							/** Language of the book text. */
							lang: z.enum(['vi', 'en']).optional(),
							/** Path relative to index.md, e.g. ./cover.jpeg. Without it a typographic cover is drawn. */
							cover: image().optional(),
							description: z.string().optional(),
							topics: z.array(z.string()).optional(),
							/** Position on the shelf and in the sidebar (ascending); unset books go last, by title. */
							order: z.number().optional(),
						})
						.optional(),
				}),
		}),
	}),
};
