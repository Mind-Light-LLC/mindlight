import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { workspaceAccent } from '@styles/palette';
import { PhilCardShell } from './PhilCardShell';

describe('PhilCardShell', () => {
  it('renders title, subtitle, badge, children, and footer using scene CSS variables', () => {
    render(
      <PhilCardShell
        title="Donor import preview"
        subtitle="Canonical column review"
        subtitleTestId="preview-subtitle"
        badge={<span>12 rows</span>}
        footer={<button type="button">Confirm</button>}
        testId="custom-phil-card"
      >
        <p>Preview body content</p>
      </PhilCardShell>,
    );

    const card = screen.getByTestId('custom-phil-card');
    expect(card).toHaveAttribute('data-accent-hex', workspaceAccent.phil);
    expect(screen.getByRole('region', { name: 'Donor import preview' })).toBe(card);
    expect(screen.getByText('Donor import preview')).toBeInTheDocument();
    expect(screen.getByTestId('preview-subtitle')).toHaveTextContent('Canonical column review');
    expect(screen.getByText('12 rows')).toBeInTheDocument();
    expect(screen.getByText('Preview body content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(card.style.background).toContain('var(--scene-surface-card');
    expect(card.style.color).toContain('var(--scene-ink');
    expect(card.style.border).toContain('var(--scene-border');
  });

  it('applies a custom workspace accentHex and falls back to workspaceAccent.phil when invalid', () => {
    const { rerender } = render(
      <PhilCardShell title="Program tool" accentHex={workspaceAccent.programs} testId="accent-card">
        <span>Body</span>
      </PhilCardShell>,
    );
    expect(screen.getByTestId('accent-card')).toHaveAttribute(
      'data-accent-hex',
      workspaceAccent.programs,
    );

    rerender(
      <PhilCardShell title="Program tool" accentHex="not-a-hex" testId="accent-card">
        <span>Body</span>
      </PhilCardShell>,
    );
    expect(screen.getByTestId('accent-card')).toHaveAttribute(
      'data-accent-hex',
      workspaceAccent.phil,
    );
  });

  it('omits optional subtitle, badge, and footer when not provided and preserves dataAttributes', () => {
    render(
      <PhilCardShell
        title="Minimal card"
        dataAttributes={{ 'data-commit-kind': 'surface_edit', 'data-phase': 'idle' }}
      >
        <span>Only body</span>
      </PhilCardShell>,
    );

    const card = screen.getByTestId('phil-card-shell');
    expect(card).toHaveAttribute('data-commit-kind', 'surface_edit');
    expect(card).toHaveAttribute('data-phase', 'idle');
    expect(card.querySelector('footer')).toBeNull();
    expect(screen.getByText('Only body')).toBeInTheDocument();
  });
});
