import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MeetPhilPage from './MeetPhilPage';
import { PHIL_STEP_MS } from './playgroundData';

const page = (
  <HelmetProvider>
    <MemoryRouter>
      <MeetPhilPage />
    </MemoryRouter>
  </HelmetProvider>
);
const renderPage = () => render(page);

const setReducedMotion = (matches: boolean) => {
  const matchMedia = (media: string) => ({ matches, media, addEventListener: vi.fn() });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
};

const chat = () => within(screen.getByRole('region', { name: 'Phil, example conversation' }));
const click = (el: HTMLElement) => fireEvent.click(el);
const finishRun = () => act(() => void vi.advanceTimersByTime(PHIL_STEP_MS * 6));

describe('MeetPhilPage', () => {
  beforeEach(() => setReducedMotion(false));
  afterEach(() => vi.useRealTimers());

  it('renders the three section headings and the closing links', () => {
    renderPage();
    for (const name of [
      'Phil works inside your workspace. Ask him what you would ask a colleague.',
      'Phil does the reading and the drafting. You make the calls.',
      'The same Monday morning, before and after Phil.',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    const home = screen.getByRole('link', { name: 'See it on your own organization' });
    expect(home).toHaveAttribute('href', '/');
    const safe = screen.getByRole('link', { name: 'How we keep your data safe' });
    expect(safe).toHaveAttribute('href', '/security');
    expect(screen.getAllByText(/Illustrative workspace\. Names and figures/)).toHaveLength(2);
  });

  it('asks the picked question in the chat once Donors is selected', () => {
    vi.useFakeTimers();
    renderPage();
    const donors = screen.getByRole('tab', { name: 'Donors' });
    click(donors);
    expect(donors).toHaveAttribute('aria-selected', 'true');

    click(screen.getByRole('button', { name: 'Brief me before I meet Maria Chen' }));
    expect(chat().getByText('Brief me before I meet Maria Chen')).toBeInTheDocument();
    expect(chat().getByText('Working on it')).toBeInTheDocument();
    finishRun();
    expect(chat().getByText('Maria has given $4,850 over four years,')).toBeInTheDocument();
    expect(chat().getByRole('button', { name: 'Save brief' })).toBeInTheDocument();
  });

  it('shows the done line after the staged card is approved', () => {
    vi.useFakeTimers();
    renderPage();
    click(screen.getByRole('tab', { name: 'Donors' }));
    finishRun();
    click(chat().getByRole('button', { name: 'Approve and send' }));
    const done = "Sent from your email. Each note is logged on the donor's record.";
    expect(chat().getByText(done)).toBeInTheDocument();
    expect(chat().getByText('Approved by you')).toBeInTheDocument();
    expect(chat().queryByRole('button', { name: 'Approve and send' })).toBeNull();
  });

  it('skips the step timer under prefers-reduced-motion', () => {
    setReducedMotion(true);
    renderPage();
    expect(chat().getByRole('button', { name: 'Approve draft' })).toBeInTheDocument();
    expect(chat().queryByText('Working on it')).toBeNull();
  });

  it('swaps the approval detail when another action is picked', () => {
    renderPage();
    expect(screen.getByText(/^Four thank-you notes wait as one card\./)).toBeInTheDocument();
    const moveMoney = screen.getByRole('button', { name: 'Move money' });
    click(moveMoney);
    expect(moveMoney).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Never: Move money')).toBeInTheDocument();
    expect(screen.getByText('There is no payment action for Phil to take.')).toBeInTheDocument();
    expect(screen.queryByText(/^Four thank-you notes wait as one card\./)).toBeNull();
  });

  it('moves the Monday clip with the slider', () => {
    renderPage();
    const layer = screen.getByTestId('monday-with');
    expect(layer.style.clipPath).toBe('inset(0 0 0 45%)');
    const slider = screen.getByRole('slider', { name: 'Drag to compare' });
    fireEvent.change(slider, { target: { value: '70' } });
    expect(layer.style.clipPath).toBe('inset(0 0 0 70%)');
  });
});
