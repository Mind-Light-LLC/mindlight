/**
 * The blog post registry: pure data, no React. One entry per published post.
 * The page components resolve a slug here for metadata and separately lazy
 * load the matching body component (see BlogPostPage), so this file stays
 * importable from tests and build tooling without pulling article content.
 */
import type { BlogAuthorship } from './components/AuthorshipBadge';

export interface BlogPostMeta {
  /** URL slug under /resources/blog/. Lowercase, hyphenated, unique. */
  slug: string;
  title: string;
  /** One-sentence standfirst shown on cards and in meta descriptions. */
  dek: string;
  /** ISO date (YYYY-MM-DD) of publication. */
  publishedOn: string;
  readingMinutes: number;
  authorship: BlogAuthorship;
  /** Small category label shown above the title. */
  eyebrow: string;
}

export const BLOG_POSTS: BlogPostMeta[] = [
  {
    slug: 'anatomy-of-an-honest-answer',
    title: 'Anatomy of an honest answer: how Phil works',
    dek: 'How a single question travels the architecture of the assistant inside every Mind Light workspace, why he sometimes refuses to answer, and how he tests himself before any change ships.',
    publishedOn: '2026-07-09',
    readingMinutes: 9,
    authorship: 'ai_verified',
    eyebrow: 'Engineering at Mind Light',
  },
];

export function findBlogPost(slug: string | undefined): BlogPostMeta | null {
  if (!slug) return null;
  return BLOG_POSTS.find((post) => post.slug === slug) ?? null;
}

/** Newest first for the index page. */
export function listBlogPosts(): BlogPostMeta[] {
  return [...BLOG_POSTS].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
}
