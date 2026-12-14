import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TYPE_STEP_MS } from '../lib/useTypewriter';
import GrantsPage from './GrantsPage';

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <GrantsPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const setReducedMotion = (matches: boolean) => {
  const matchMedia = (media: string) => ({ matches, media, addEventListener: vi.fn() });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
};

describe('GrantsPage', () => {
  beforeEach(() => setReducedMotion(true));
  afterEach(() => vi.useRealTimers());

  it('renders the hero, the four sections and the closing links', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Every grant you are working, from first read to hearing back.',
    );
    for (const name of [
      'See which funders actually fit your mission, and why.',
      'One timeline for every award, deadline, and requirement.',
      'Proposals written from your real filings, with citations attached.',
      'See it on your own grants.',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('link', { name: 'Request a demo' })[0]).toHaveAttribute(
      'href',
      '/request-demo',
    );
  });

  it('filters the board by stage', () => {
    renderPage();
    expect(screen.getByText('4 grants on the board')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Awarded' }));
    expect(screen.getByText('1 grant on the board')).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Hometown Bank community fund' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Submitted' }));
    expect(screen.getByText('Nothing in this stage yet.')).toBeInTheDocument();
  });

  it('swaps the fit reasons when another funder is picked', () => {
    renderPage();
    const why = () => within(screen.getByTestId('funder-why'));
    expect(
      why().getByRole('heading', { name: 'Riverside Community Foundation' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /State Arts Council/ }));
    expect(why().getByRole('heading', { name: 'State Arts Council' })).toBeInTheDocument();
    expect(screen.getByText(/Requires a matching grant/)).toBeInTheDocument();
  });

  it('shows the date under the pointer and the grant behind a marker', () => {
    renderPage();
    const track = screen.getByRole('group', { name: 'Deadlines, August to October' });
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 920,
    } as DOMRect);
    fireEvent(track, new MouseEvent('pointermove', { clientX: 460, bubbles: true }));
    expect(screen.getByText('Sep 16')).toBeInTheDocument();

    const marker = screen.getByRole('button', {
      name: 'Riverside Community Foundation, Submit, Oct 15',
    });
    fireEvent.mouseEnter(marker);
    expect(within(marker).getByRole('tooltip')).toHaveTextContent('Submit, Oct 15, in 21 days');
    fireEvent.click(marker);
    const detail = within(screen.getByTestId('timeline-detail'));
    expect(detail.getByText('Next example step: Check eligibility')).toBeInTheDocument();
    expect(detail.getByText('Oct 15, in 21 days.')).toBeInTheDocument();
  });

  it('moves the window a month at a time and back to today', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Later months' }));
    expect(
      screen.getByRole('group', { name: 'Deadlines, September to November' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'County Aging Services renewal, Submit, Nov 1' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset example window' }));
    expect(screen.getByRole('group', { name: 'Deadlines, August to October' })).toBeInTheDocument();
  });

  it('lights the source a citation came from, and types the draft over time', () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    renderPage();
    expect(screen.queryByText(/Community Kitchen served 1,240 households/)).toBeNull();
    act(() => void vi.advanceTimersByTime(TYPE_STEP_MS * 200));
    expect(screen.getByText(/Community Kitchen served 1,240 households/)).toBeInTheDocument();
    const cite = screen.getByRole('button', { name: '[2] After-school meals program' });
    fireEvent.mouseEnter(cite);
    expect(screen.getByTestId('source-2').className).toMatch(/sourceLit/);
    fireEvent.mouseLeave(cite);
    expect(screen.getByTestId('source-2').className).not.toMatch(/sourceLit/);
  });
});
