/**
 * Registry integrity for the public blog. Guards the contract the pages and
 * the routes rely on: unique lowercase slugs, complete metadata, honest
 * authorship labels, and copy that follows the public-site style rules
 * (no em dashes, mindlight.studio only).
 */
import { describe, expect, it } from 'vitest';
import { BLOG_POSTS, findBlogPost, listBlogPosts } from './blogPosts';
import { formatBlogDate } from './formatBlogDate';

describe('blog post registry', () => {
  it('has at least the launch post', () => {
    expect(BLOG_POSTS.length).toBeGreaterThanOrEqual(1);
    expect(findBlogPost('anatomy-of-an-honest-answer')?.title).toMatch(/honest answer/i);
  });

  it('every slug is unique, lowercase, and url safe', () => {
    const slugs = BLOG_POSTS.map((post) => post.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('every post carries complete metadata', () => {
    for (const post of BLOG_POSTS) {
      expect(post.title.trim().length).toBeGreaterThan(0);
      expect(post.dek.trim().length).toBeGreaterThan(20);
      expect(post.eyebrow.trim().length).toBeGreaterThan(0);
      expect(post.publishedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(post.readingMinutes).toBeGreaterThan(0);
      expect(['ai_verified', 'human']).toContain(post.authorship);
    }
  });

  it('copy follows the public-site style rules', () => {
    for (const post of BLOG_POSTS) {
      const copy = `${post.title} ${post.dek} ${post.eyebrow}`;
      expect(copy).not.toContain('—');
      expect(copy).not.toMatch(/mindlight\.(org|com)/i);
    }
  });

  it('findBlogPost returns null for unknown or missing slugs', () => {
    expect(findBlogPost('not-a-real-post')).toBeNull();
    expect(findBlogPost(undefined)).toBeNull();
  });

  it('listBlogPosts sorts newest first', () => {
    const dates = listBlogPosts().map((post) => post.publishedOn);
    const sorted = [...dates].sort((a, b) => b.localeCompare(a));
    expect(dates).toEqual(sorted);
  });
});

describe('formatBlogDate', () => {
  it('formats an ISO date without timezone drift', () => {
    expect(formatBlogDate('2026-07-09')).toBe('July 9, 2026');
    expect(formatBlogDate('2026-01-31')).toBe('January 31, 2026');
  });

  it('returns malformed input unchanged', () => {
    expect(formatBlogDate('not-a-date')).toBe('not-a-date');
  });
});
