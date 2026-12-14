import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TYPE_STEP_MS } from '../lib/useTypewriter';
import DonorsPage from './DonorsPage';

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <DonorsPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const setReducedMotion = (matches: boolean) => {
  const matchMedia = (media: string) => ({ matches, media, addEventListener: vi.fn() });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
};
const sheet = () => within(screen.getByTestId('donor-sheet'));

describe('DonorsPage', () => {
  beforeEach(() => setReducedMotion(true));
  afterEach(() => vi.useRealTimers());

  it('renders the hero, both sections and the closing links', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'One record per donor, with the whole relationship in it.',
    );
    for (const name of [
      'See the relationship, not just the last gift.',
      'Thank every donor in your own voice, not a template.',
      'See it on your own donors.',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('link', { name: 'Request a demo' })[0]).toHaveAttribute(
      'href',
      '/request-demo',
    );
  });

  it('switches the worklist group', () => {
    renderPage();
    expect(screen.getByRole('article', { name: 'Maria Chen' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reaching out · 2' }));
    expect(screen.getByRole('article', { name: 'Tarvinder Singh' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Check in' })).toHaveLength(2);
  });

  it('filters the directory as you type and opens the picked record', () => {
    renderPage();
    expect(screen.getByText('6 example donors')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search donors' }), {
      target: { value: 'gala' },
    });
    expect(screen.getByText('2 example donors')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Priya Natarajan/ }));
    expect(sheet().getByRole('heading', { name: 'Priya Natarajan' })).toBeInTheDocument();
    fireEvent.click(sheet().getByRole('button', { name: 'Tasks' }));
    expect(sheet().getByText('Lapsed 14 months; warm re-ask drafted')).toBeInTheDocument();
    expect(sheet().queryByText('Gift of $1,000, gala table')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search donors' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByText(/No donor matches that/)).toBeInTheDocument();
  });

  it('types the note, then acknowledges a preview without claiming an email was sent', () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    renderPage();
    const approve = screen.getByRole('button', { name: 'Preview approval' });
    expect(approve).toBeDisabled();
    expect(screen.getByText('Writing')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(TYPE_STEP_MS * 200));
    expect(screen.getByText('Needs your yes')).toBeInTheDocument();
    expect(screen.getByText(/You doubled your gift this year/)).toBeInTheDocument();
    fireEvent.click(approve);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Example approved. No email was sent and no donor record was changed.',
    );
    expect(screen.getByText('Example approved')).toBeInTheDocument();
    expect(screen.queryByText('Sent')).toBeNull();
  });

  it('marks unsupported preview actions as disabled and avoids nonfunctional tabs', () => {
    renderPage();
    for (const name of [
      'Upload donation records',
      'Add a donor by hand',
      'Ask Phil what stands out',
      'Group households',
      'Import Donor List',
      'Deepen this brief with Phil',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    for (const button of screen.getAllByRole('button', { name: 'Draft thank-you' })) {
      expect(button).toBeDisabled();
    }
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText(/disabled in this preview/)).toBeInTheDocument();
  });
});
