# Blog (public, under Resources)

The public engineering and product blog at `/resources/blog` (index) and
`/resources/blog/:slug` (posts). Linked from the navbar Resources dropdown
(`src/config/navigation/dropdowns.ts`); routes registered in
`src/app/routes/legalEventsMarketingRoutes.tsx`.

## Structure

- `blogPosts.ts`: the registry. Pure metadata (slug, title, dek, date,
  authorship). One entry per published post. Tests in `blogPosts.test.ts`
  enforce unique slugs, complete fields, and the public-site copy rules
  (no em dashes, mindlight.studio only).
- `BlogIndexPage.tsx` / `BlogPostPage.tsx`: the two route pages. The post
  page owns the shared shell (hero, byline, authorship pills, footer) so
  every post renders consistently; bodies are code-split per post.
- `posts/<slug>/`: one directory per article body. Keep copy em-dash free
  and honest per `.claude/rules/public-site.md`.
- `components/AuthorshipBadge.tsx`: the site-wide authorship disclosure.
  Every post is labeled `ai_verified` ("Written by AI" + "Verified by
  humans") or `human` ("Written by human"). This is policy, not decoration:
  we label our writing the way Phil labels his answers.
- `hooks/useBlogPageMeta.ts`: per-page title, description, canonical, and
  Open Graph tags (the SPA has no helmet library).

## Adding a post

1. Add the body under `posts/<slug>/` (split files near the 300-line target).
2. Register metadata in `blogPosts.ts` and the lazy body in
   `BlogPostPage.tsx` (`POST_BODIES`).
3. Set `authorship` honestly. Run the blog vitest suites and
   `npm run verify:merge`.

Import from outside only via `@features/blog` (`index.ts`); the route file's
deep imports are the sanctioned code-splitting exception.
