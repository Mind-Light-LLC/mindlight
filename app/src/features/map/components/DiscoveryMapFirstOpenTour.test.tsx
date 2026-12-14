import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { popOverlay, pushOverlay, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { DiscoveryMapFirstOpenTour } from './DiscoveryMapFirstOpenTour';
import { MAP_UI_ACTION_EVENT, type MapUiAction } from '../utils/mapUiActionBus';
import { DISCOVERY_TOUR_PROMPTS } from '../utils/discoveryTourPrompts';

const h = vi.hoisted(() => ({
  shouldShow: true,
  dismiss: vi.fn(),
}));

vi.mock('../hooks/useMapFirstOpenTour', () => ({
  useMapFirstOpenTour: () => ({ shouldShow: h.shouldShow, dismiss: h.dismiss }),
}));

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ shouldReduceMotion: false }),
}));

/** Collects actions the tour dispatches onto the real map UI action bus. */
function collectBusActions(): MapUiAction[] {
  const actions: MapUiAction[] = [];
  window.addEventListener(MAP_UI_ACTION_EVENT, (event) => {
    const detail = (event as CustomEvent<{ action?: MapUiAction }>).detail;
    if (detail?.action) actions.push(detail.action);
  });
  return actions;
}

describe('DiscoveryMapFirstOpenTour', () => {
  beforeEach(() => {
    h.shouldShow = true;
    h.dismiss.mockClear();
    resetOverlayRuntime();
  });
  afterEach(() => resetOverlayRuntime());

  it('renders the replay pill instead of the card once the tour has been seen', () => {
    h.shouldShow = false;
    render(<DiscoveryMapFirstOpenTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Replay the map tour' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // Reopening a seen tour must not re-mark storage.
    fireEvent.click(screen.getByRole('button', { name: 'Close tour' }));
    expect(h.dismiss).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Replay the map tour' })).toBeInTheDocument();
  });

  it('never mentions the removed Watch mode on any step', () => {
    render(<DiscoveryMapFirstOpenTour />);
    for (let i = 0; i < 3; i += 1) {
      expect(screen.queryByText(/watch/i)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(screen.queryByText(/watch/i)).toBeNull();
  });

  it('dispatches a real search action when an example prompt chip is tapped, and reset on clear', () => {
    const actions = collectBusActions();
    render(<DiscoveryMapFirstOpenTour />);

    const first = DISCOVERY_TOUR_PROMPTS[0];
    fireEvent.click(screen.getByRole('button', { name: first.query }));
    expect(actions).toContainEqual({ type: 'search', query: first.query });
    expect(screen.getByText(new RegExp(`matching .${first.query}`))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear it' }));
    expect(actions).toContainEqual({ type: 'reset' });
  });

  it('renders a non-modal dialog (no aria-modal, so the map underneath stays operable)', () => {
    render(<DiscoveryMapFirstOpenTour />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(dialog).toHaveAttribute('aria-label', 'Discovery Map quick tour, step 1 of 4');
  });

  it('opens on the search step and steps forward through markers, filters, and modes', () => {
    render(<DiscoveryMapFirstOpenTour />);
    expect(screen.getByText('Search for what you care about')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Tap a marker to see who they are')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Narrow it down with filters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Switch how you explore')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start exploring' })).toBeInTheDocument();
  });

  it('does not show a Back button on the first step, but shows one after advancing', () => {
    render(<DiscoveryMapFirstOpenTour />);
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Search for what you care about')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('calls dismiss instead of advancing past the last step', () => {
    render(<DiscoveryMapFirstOpenTour />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start exploring' }));
    expect(h.dismiss).toHaveBeenCalledTimes(1);
  });

  it('calls dismiss from the Skip link and from the close button', () => {
    render(<DiscoveryMapFirstOpenTour />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(h.dismiss).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close tour' }));
    expect(h.dismiss).toHaveBeenCalledTimes(2);
  });

  // Escape comes through the Modal contract's document listener since D1.1c,
  // so the card closes only while it is the topmost overlay.
  it('calls dismiss on Escape', () => {
    render(<DiscoveryMapFirstOpenTour />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(h.dismiss).toHaveBeenCalledTimes(1);
  });

  it('leaves Escape to an overlay raised above it', () => {
    render(<DiscoveryMapFirstOpenTour />);
    pushOverlay('sheet-over-the-map', 1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(h.dismiss).not.toHaveBeenCalled();
    popOverlay('sheet-over-the-map');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(h.dismiss).toHaveBeenCalledTimes(1);
  });

  it('never traps focus or locks the page: the map behind it stays live', () => {
    render(<DiscoveryMapFirstOpenTour />);
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});

describe('docking while a search is active', () => {
  beforeEach(() => {
    h.shouldShow = true;
    h.dismiss.mockClear();
  });

  it('docks the card and drops the illustration when searchActive is set', () => {
    const { container, rerender } = render(<DiscoveryMapFirstOpenTour searchActive={false} />);
    const wrap = () => container.firstElementChild as HTMLElement;
    expect(wrap().className).not.toMatch(/Docked/);

    rerender(<DiscoveryMapFirstOpenTour searchActive />);
    expect(wrap().className).toMatch(/Docked/);
    // The dialog itself survives docking: same steps, same controls.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });
});
