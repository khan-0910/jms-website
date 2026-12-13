// Maritime insights: one post a week, written by scripts/weekly-post.mjs (or by hand).
// Each post is a Markdown file in src/content/insights/. Set draft: true to hide one.
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const insights = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/insights' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    cover: z.string().default('/images/2023/09/JmbBanImgOne.jpg'),
    tags: z.array(z.string()).default([]),
    // stories the post is based on; always shown with a link back to the publisher
    sources: z.array(z.object({ name: z.string(), title: z.string(), url: z.string().url() })).default([]),
    kind: z.enum(['brief', 'digest', 'article']).default('article'),
    draft: z.boolean().default(false),
  }),
});

export const collections = { insights };
