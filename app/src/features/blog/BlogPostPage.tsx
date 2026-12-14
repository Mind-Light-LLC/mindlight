/**
 * /resources/blog/:slug. The shared post shell: hero (eyebrow, title, dek,
 * authorship byline), then the lazily loaded article body for the slug.
 * Unknown slugs redirect to the index. Bodies are code-split per post so the
 * index page never pays for article content.
 */
import React, { Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { BLOG, SANS, SERIF, eyebrowStyle } from './blogStyles';
import { findBlogPost } from './blogPosts';
import { AuthorshipBadge } from './components/AuthorshipBadge';
import GenerosityFresco from './components/GenerosityFresco';
import { useBlogPageMeta } from './hooks/useBlogPageMeta';
import { formatBlogDate } from './formatBlogDate';

const POST_BODIES: Record<string, React.LazyExoticComponent<React.ComponentType>> = {
  'anatomy-of-an-honest-answer': React.lazy(
    /* eslint-disable-next-line no-restricted-syntax -- Per-post code splitting: article bodies stay out of the shared post-shell chunk, mirroring route-level splitting. */
    () => import('./posts/anatomy/AnatomyPost'),
  ),
};

function PostBodyFallback() {
  return (
    <p style={{ fontFamily: SANS, fontSize: '0.9rem', color: BLOG.muted }} role="status">
      Loading the article...
    </p>
  );
}

function PostShell({ slug }: { slug: string }) {
  const post = findBlogPost(slug);
  const Body = POST_BODIES[slug];

  useBlogPageMeta({
    title: post ? `${post.title} | Mind Light` : 'Blog | Mind Light',
    description: post?.dek ?? 'Notes from the build at Mind Light.',
    path: `/resources/blog/${slug}`,
    ogType: 'article',
  });

  if (!post || !Body) {
    return <Navigate to="/resources/blog" replace />;
  }

  return (
    <main
      className="ml-blog-shell"
      style={{
        minHeight: '100vh',
        background: BLOG.bg,
        color: BLOG.ink,
        fontFamily: SERIF,
        boxSizing: 'border-box',
      }}
    >
      {/* Same left-edge fix as the index (see BlogIndexPage.tsx): match the
          navbar's own padding instead of centering independently. */}
      <style>{`
        .ml-blog-shell { padding: 120px 4rem 8rem; }
        @media (max-width: 1023px) { .ml-blog-shell { padding: 120px 1.5rem 8rem; } }
      `}</style>
      <article style={{ maxWidth: 700, width: '100%' }}>
        <header>
          <Link
            to="/resources/blog"
            style={{
              fontFamily: SANS,
              fontSize: '0.8rem',
              fontWeight: 700,
              color: BLOG.goldDeep,
              textDecoration: 'none',
            }}
          >
            &larr; All posts
          </Link>
          <div style={{ marginTop: '1.6rem' }}>
            <GenerosityFresco size="hero" />
          </div>
          <div style={{ ...eyebrowStyle, marginTop: '1.4rem' }}>{post.eyebrow}</div>
          <h1
            style={{
              fontSize: 'clamp(1.9rem, 5.4vw, 2.6rem)',
              lineHeight: 1.12,
              fontWeight: 700,
              letterSpacing: '-0.01em',
              margin: '0.4rem 0 1rem',
            }}
          >
            {post.title}
          </h1>
          <p
            style={{
              fontFamily: SANS,
              fontSize: '1.05rem',
              lineHeight: 1.55,
              color: BLOG.muted,
              margin: '0 0 1.2rem',
              maxWidth: '60ch',
            }}
          >
            {post.dek}
          </p>
          <div
            style={{
              fontFamily: SANS,
              fontSize: '0.8rem',
              color: BLOG.muted,
              padding: '14px 0',
              borderTop: `1px solid ${BLOG.hair}`,
              borderBottom: `1px solid ${BLOG.hair}`,
              display: 'flex',
              gap: '0.9em',
              flexWrap: 'wrap',
              alignItems: 'center',
              marginBottom: '2em',
            }}
          >
            <AuthorshipBadge size="md" />
            <span>
              {formatBlogDate(post.publishedOn)} · {post.readingMinutes} min read
            </span>
          </div>
        </header>

        <Suspense fallback={<PostBodyFallback />}>
          <Body />
        </Suspense>

        <footer
          style={{
            borderTop: `1px solid ${BLOG.hair}`,
            paddingTop: '1.4em',
            marginTop: '2.6em',
            fontFamily: SANS,
            fontSize: '0.85rem',
            color: BLOG.muted,
          }}
        >
          Phil is part of every Mind Light workspace at{' '}
          <span style={{ color: BLOG.goldDeep, fontWeight: 700 }}>mindlight.studio</span>. Counts in
          this post reflect our merge gate at time of writing; the battery grows with every behavior
          we pin.
        </footer>
      </article>
    </main>
  );
}

export function BlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  if (!slug) return <Navigate to="/resources/blog" replace />;
  return <PostShell slug={slug} />;
}

export default BlogPostPage;
