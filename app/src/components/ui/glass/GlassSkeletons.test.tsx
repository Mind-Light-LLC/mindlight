import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

import { SkeletonCard, SkeletonRow } from './GlassSkeletons';
import glassStyles from './glass.module.css';
import styles from './glassSkeleton.module.css';

describe('SkeletonCard', () => {
  it('renders a busy status region on the glass surface tier', () => {
    render(<SkeletonCard data-testid="skeleton-card" />);
    expect(screen.getByTestId('skeleton-card')).toHaveClass(glassStyles.surface);
    const status = screen.getByRole('status', { name: 'Loading' });
    expect(status).toHaveAttribute('aria-busy', 'true');
  });

  it('renders the requested number of body lines plus a title block, all aria-hidden', () => {
    render(<SkeletonCard lines={4} data-testid="skeleton-card" />);
    const blocks = screen.getByTestId('skeleton-card').querySelectorAll(`.${styles.block}`);
    expect(blocks).toHaveLength(5);
    blocks.forEach((block) => expect(block).toHaveAttribute('aria-hidden'));
  });

  it('accepts a custom aria-label', () => {
    render(<SkeletonCard aria-label="Loading programs" />);
    expect(screen.getByRole('status', { name: 'Loading programs' })).toBeInTheDocument();
  });
});

describe('SkeletonRow', () => {
  it('renders a busy status region with leading, text, and value blocks', () => {
    render(<SkeletonRow data-testid="skeleton-row" />);
    const row = screen.getByTestId('skeleton-row');
    expect(row).toHaveAttribute('role', 'status');
    expect(row).toHaveAttribute('aria-busy', 'true');
    expect(row.querySelectorAll(`.${styles.block}`)).toHaveLength(4);
  });

  it('omits the leading block when leading is false', () => {
    render(<SkeletonRow leading={false} data-testid="skeleton-row" />);
    expect(screen.getByTestId('skeleton-row').querySelectorAll(`.${styles.block}`)).toHaveLength(3);
  });
});
