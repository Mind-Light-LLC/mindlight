import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ComposerSection } from './ComposerSection';

describe('ComposerSection', () => {
  it('renders its label and children', () => {
    render(
      <ComposerSection label="When it runs">
        <input aria-label="Frequency" />
      </ComposerSection>,
    );
    expect(screen.getByRole('button', { name: /when it runs/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Frequency')).toBeInTheDocument();
  });

  /**
   * The filled count is what makes a section legible without opening it, which
   * is the whole reason a composer is grouped rather than flat.
   */
  it('reports how many fields carry a value, and hides the badge at zero', () => {
    const { rerender } = render(
      <ComposerSection label="Reach" filled={0}>
        <span>body</span>
      </ComposerSection>,
    );
    expect(screen.queryByText(/set$/)).not.toBeInTheDocument();

    rerender(
      <ComposerSection label="Reach" filled={3}>
        <span>body</span>
      </ComposerSection>,
    );
    expect(screen.getByText('3 set')).toBeInTheDocument();
  });

  it('collapses and expands, and says which it is', () => {
    render(
      <ComposerSection label="Who runs it">
        <input aria-label="Lead" />
      </ComposerSection>,
    );
    const toggle = screen.getByRole('button', { name: /who runs it/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Lead')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByLabelText('Lead')).toBeInTheDocument();
  });

  it('can start collapsed, keeping its label and count readable', () => {
    render(
      <ComposerSection label="Public face" filled={2} defaultOpen={false}>
        <input aria-label="Slug" />
      </ComposerSection>,
    );
    expect(screen.queryByLabelText('Slug')).not.toBeInTheDocument();
    expect(screen.getByText('2 set')).toBeInTheDocument();
  });
});
