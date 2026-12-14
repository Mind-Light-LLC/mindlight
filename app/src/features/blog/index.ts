/**
 * Public blog feature barrel. Route-level code splitting deep-imports the
 * two page modules directly (matching the existing lazyRoute convention in
 * legalEventsMarketingRoutes); every other consumer imports from here.
 */
export { BlogIndexPage } from './BlogIndexPage';
export { BlogPostPage } from './BlogPostPage';
export { BLOG_POSTS, findBlogPost, listBlogPosts, type BlogPostMeta } from './blogPosts';
export { AuthorshipBadge, type BlogAuthorship } from './components/AuthorshipBadge';
