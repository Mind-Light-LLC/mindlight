import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FinancesPage from './FinancesPage';
import { REPORT_STEP_MS } from './financesData';

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <FinancesPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const setReducedMotion = (matches: boolean) => {
  const matchMedia = (media: string) => ({ matches, media, addEventListener: vi.fn() });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
};

describe('FinancesPage', () => {
  beforeEach(() => setReducedMotion(true));
  afterEach(() => vi.useRealTimers());

  it('renders the hero, both sections and the closing links', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'See where your finances stand, and what is ready to report.',
    );
    for (const name of [
      'Donations arrive tagged to the program that raised them.',
      'Board-ready reports on one audit-ready trail.',
      'See it on your own books.',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByTestId('days-cash')).toHaveTextContent('142');
  });

  it('switches the workspace tabs and ticks off what needs you', () => {
    renderPage();
    const needs = screen.getByRole('button', { name: 'Code 4 transactions' });
    expect(screen.getByText('3 of 3 waiting on you')).toBeInTheDocument();
    fireEvent.click(needs);
    expect(needs).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 of 3 waiting on you')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Funds' }));
    expect(screen.getByText('Fund Balances')).toBeInTheDocument();
    expect(screen.getByText('County Aging Services grant')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Money In' }));
    expect(screen.getByText('Money arriving')).toBeInTheDocument();
  });

  it('lights a source and its destinations in the money flow', () => {
    renderPage();
    const events = screen.getByRole('button', { name: /Events \$41K/ });
    fireEvent.mouseEnter(events);
    expect(events).toHaveAttribute('aria-pressed', 'true');
    // Events money is unrestricted, so it reaches programs and overhead but never the restricted bucket.
    expect(screen.getByTestId('flow-dest-1').className).toMatch(/nodeOn/);
    expect(screen.getByTestId('flow-dest-2').className).toMatch(/nodeOn/);
    expect(screen.getByTestId('flow-dest-0').className).not.toMatch(/nodeOn/);
    fireEvent.mouseLeave(events);
    expect(events).toHaveAttribute('aria-pressed', 'false');
  });

  it('runs the preparation steps, then draws the picked report', () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    renderPage();
    expect(screen.getByTestId('report-preview')).toHaveTextContent(
      'Budget vs actual, year to date',
    );
    fireEvent.click(screen.getByRole('button', { name: /Tax summary/ }));
    expect(screen.queryByTestId('report-preview')).toBeNull();
    expect(screen.getByText('Preparing')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(REPORT_STEP_MS * 5));
    const preview = within(screen.getByTestId('report-preview'));
    expect(preview.getByText('Form 990, Part IX preview')).toBeInTheDocument();
    expect(preview.getByText(/Known gaps: 4 uncoded transactions/)).toBeInTheDocument();
    expect(screen.getByText('Prepared')).toBeInTheDocument();
  });
});
