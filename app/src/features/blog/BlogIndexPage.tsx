/**
 * /resources/blog. Notes from the build: the public index of Mind Light
 * engineering and product writing. Every card carries the authorship
 * disclosure pills (AI-drafted and human-verified, or human-written).
 */
import React from 'react';
import { Link } from 'react-router';
import { BLOG, SANS, SERIF, eyebrowStyle } from './blogStyles';
import { listBlogPosts } from './blogPosts';
import { AuthorshipBadge } from './components/AuthorshipBadge';
import GenerosityFresco from './components/GenerosityFresco';
import { useBlogPageMeta } from './hooks/useBlogPageMeta';
import { formatBlogDate } from './formatBlogDate';

export function BlogIndexPage() {
  useBlogPageMeta({
    title: 'Blog | Mind Light',
    description:
      'Notes from the build: engineering and product writing from the Mind Light team, with honest authorship labels on every post.',
    path: '/resources/blog',
    ogType: 'website',
  });

  const posts = listBlogPosts();

  return (
    <main
      className="ml-blog-shell"
      style={{
        minHeight: '100vh',
        background: BLOG.bg,
        color: BLOG.ink,
        fontFamily: SANS,
        boxSizing: 'border-box',
      }}
    >
      {/* Left edge matches the navbar's own padding (NavContent.tsx: 4rem
          desktop, 1.5rem below its 1024px compact breakpoint) so the page
          title lines up under the logo instead of centering independently
          in the viewport. */}
      <style>{`
        .ml-blog-shell { padding: 120px 4rem 8rem; }
        @media (max-width: 1023px) { .ml-blog-shell { padding: 120px 1.5rem 8rem; } }
        .ml-blog-row h2 { transition: color 0.15s ease; } .ml-blog-row:hover h2 { color: ${BLOG.goldDeep}; }
      `}</style>
      <div style={{ maxWidth: 760, width: '100%' }}>
        <header style={{ marginBottom: '3rem' }}>
          <span style={eyebrowStyle}>Resources</span>
          <h1
            style={{
              fontFamily: SERIF,
              fontSize: 'clamp(2rem, 5vw, 2.75rem)',
              fontWeight: 700,
              letterSpacing: '-0.01em',
              lineHeight: 1.12,
              margin: '0.4rem 0 0.75rem',
            }}
          >
            Notes from the build
          </h1>
          <p
            style={{
              fontSize: '1.02rem',
              lineHeight: 1.6,
              color: BLOG.muted,
              margin: 0,
              maxWidth: '58ch',
            }}
          >
            Engineering and product writing from the Mind Light team.
          </p>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {posts.map((post, i) => (
            <Link
              key={post.slug}
              to={`/resources/blog/${post.slug}`}
              className="ml-blog-row"
              style={{
                display: 'block',
                padding: '1.9rem 0',
                textDecoration: 'none',
                color: BLOG.ink,
                borderTop: i === 0 ? 'none' : `1px solid ${BLOG.hair}`,
              }}
            >
              <div style={{ marginBottom: '1rem' }}>
                <GenerosityFresco size="band" variantIndex={i} />
              </div>
              <span style={eyebrowStyle}>{post.eyebrow}</span>
              <h2
                style={{
                  fontFamily: SERIF,
                  fontSize: 'clamp(1.4rem, 2.4vw, 1.7rem)',
                  fontWeight: 700,
                  lineHeight: 1.2,
                  letterSpacing: '-0.01em',
                  margin: '0.5rem 0 0.55rem',
                }}
              >
                {post.title}
              </h2>
              <p
                style={{
                  fontSize: '0.98rem',
                  lineHeight: 1.6,
                  color: BLOG.muted,
                  margin: '0 0 1rem',
                  maxWidth: '62ch',
                }}
              >
                {post.dek}
              </p>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <AuthorshipBadge />
                <span style={{ fontSize: '0.8rem', color: BLOG.muted }}>
                  {formatBlogDate(post.publishedOn)} · {post.readingMinutes} min read
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}

export default BlogIndexPage;
