import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

import { radius } from '@styles/tokens';
import { GlassCard } from './GlassCard';
import styles from './glass.module.css';

describe('GlassCard', () => {
  it('renders children on the surface tier by default with 2xl radius', () => {
    render(
      <GlassCard data-testid="card">
        <span>Card content</span>
      </GlassCard>,
    );
    const card = screen.getByTestId('card');
    expect(card).toHaveClass(styles.surface);
    expect(card).toHaveAttribute('data-glass-tier', 'surface');
    expect(card.style.borderRadius).toBe(radius['2xl']);
    expect(screen.getByText('Card content')).toBeInTheDocument();
  });

  it('maps tier to the existing glass surfaces', () => {
    render(
      <GlassCard tier="chrome" data-testid="chrome-card">
        chrome
      </GlassCard>,
    );
    expect(screen.getByTestId('chrome-card')).toHaveClass(styles.chrome);
  });

  it('applies a workspace accent as a tinted border and glow, not a background', () => {
    render(
      <GlassCard accent="#9B59B6" data-testid="accent-card">
        accent
      </GlassCard>,
    );
    const card = screen.getByTestId('accent-card');
    expect(card.style.border).toContain('rgba(155, 89, 182');
    expect(card.style.boxShadow).toContain('rgba(155, 89, 182');
    expect(card.style.background).toContain('var(--ml-glass-surface-bg');
  });

  it('falls back to neutral glass on an invalid accent', () => {
    render(
      <GlassCard accent="not-a-hex" data-testid="bad-accent">
        neutral
      </GlassCard>,
    );
    const card = screen.getByTestId('bad-accent');
    expect(card.style.border).toContain('var(--ml-glass-surface-border');
  });

  it('respects as, padding, radius, and merges className', () => {
    render(
      <GlassCard as="section" padding="1rem" radius="3xl" className="extra" data-testid="opts">
        opts
      </GlassCard>,
    );
    const card = screen.getByTestId('opts');
    expect(card.tagName).toBe('SECTION');
    expect(card.style.padding).toBe('1rem');
    expect(card.style.borderRadius).toBe(radius['3xl']);
    expect(card).toHaveClass('extra');
  });
});
