/**
 * Author byline for blog posts — an avatar chip + author name, in the editorial
 * style of a modern product blog. Posts are bylined to their author (Dishant
 * Pujara) rather than labeled by authorship method.
 */
import React from 'react';
import { BLOG, SANS } from '../blogStyles';

export type BlogAuthorship = 'ai_verified' | 'human';

export const BLOG_AUTHOR = 'Dishant Pujara';

interface AuthorshipBadgeProps {
  /** Retained for data compatibility; the byline is the same for every post. */
  authorship?: BlogAuthorship;
  /** Larger avatar + name for the post header. */
  size?: 'sm' | 'md';
}

export function AuthorshipBadge({ size = 'sm' }: AuthorshipBadgeProps) {
  const av = size === 'md' ? 32 : 24;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        aria-hidden
        style={{
          width: av,
          height: av,
          borderRadius: '50%',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #D4AF37, #B8860B)',
          color: '#fff',
          fontFamily: SANS,
          fontSize: size === 'md' ? '0.72rem' : '0.6rem',
          fontWeight: 800,
          letterSpacing: '0.02em',
          flexShrink: 0,
        }}
      >
        DP
      </span>
      <span
        style={{
          fontFamily: SANS,
          fontSize: size === 'md' ? '0.9rem' : '0.82rem',
          fontWeight: 600,
          color: BLOG.ink,
        }}
      >
        {BLOG_AUTHOR}
      </span>
    </span>
  );
}
