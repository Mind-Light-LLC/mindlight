/**
 * Render smoke for the blog pages: the index lists the launch post with its
 * authorship pills, the post route renders the article body for a known
 * slug, and an unknown slug redirects back to the index.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { BlogIndexPage } from './BlogIndexPage';
import { BlogPostPage } from './BlogPostPage';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/resources/blog" element={<BlogIndexPage />} />
        <Route path="/resources/blog/:slug" element={<BlogPostPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('BlogIndexPage', () => {
  it('lists the launch post bylined to the author and sets the page title', () => {
    renderAt('/resources/blog');
    expect(screen.getByRole('heading', { name: /notes from the build/i })).toBeTruthy();
    expect(screen.getByText(/anatomy of an honest answer/i)).toBeTruthy();
    expect(screen.getAllByText(/dishant pujara/i).length).toBeGreaterThan(0);
    expect(document.title).toContain('Blog');
  });
});

describe('BlogPostPage', () => {
  it('renders the article body for a known slug', async () => {
    renderAt('/resources/blog/anatomy-of-an-honest-answer');
    expect(
      screen.getByRole('heading', { level: 1, name: /anatomy of an honest answer/i }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(/citations or silence/i)).toBeTruthy();
    });
    expect(screen.getAllByText(/written by ai/i).length).toBeGreaterThan(0);
    expect(document.title).toContain('Anatomy of an honest answer');
  });

  it('redirects an unknown slug to the index', async () => {
    renderAt('/resources/blog/this-post-does-not-exist');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /notes from the build/i })).toBeTruthy();
    });
  });
});
