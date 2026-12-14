import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BrandShowcase, { givingStatements } from './BrandShowcase';

vi.mock('./BrandShowcaseCanvas', () => ({
  BrandShowcaseCanvas: () => <div data-testid="brand-showcase-canvas-stub" />,
}));

const EM_DASH = '\u2014';

describe('BrandShowcase', () => {
  it('renders the hero headline, subcopy, and quote card counter', () => {
    render(<BrandShowcase />);

    expect(
      screen.getByRole('heading', { level: 2, name: /The Engine of\s+Social Progress/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Nonprofits are the vital catalyst for a more just, creative/i),
    ).toBeInTheDocument();

    const quoteCard = screen.getByTestId('login-brand-quote-card');
    expect(quoteCard).toBeInTheDocument();
    expect(within(quoteCard).getByText(/^(0[1-9]|1[0-9]|20)\s*\/\s*20$/)).toBeInTheDocument();
  });

  it('docks the quote card in the lower showcase column via marginTop auto', () => {
    render(<BrandShowcase />);

    const column = screen.getByTestId('login-brand-showcase-column');
    const quoteCard = screen.getByTestId('login-brand-quote-card');

    expect(column).toContainElement(quoteCard);
    expect(column.style.alignSelf).toBe('stretch');
    expect(column.style.display).toBe('flex');
    expect(column.style.flexDirection).toBe('column');
    expect(column.style.justifyContent).toBe('space-between');
    expect(quoteCard.style.marginTop).toBe('auto');
  });

  it('contains zero em dashes across all configured and rendered giving statements', () => {
    expect(givingStatements).toHaveLength(20);
    for (const statement of givingStatements) {
      expect(statement.includes(EM_DASH)).toBe(false);
    }

    const { container } = render(<BrandShowcase />);
    expect(container.textContent?.includes(EM_DASH)).toBe(false);
  });
});
