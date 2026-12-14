import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NetworkOpenBar } from './NetworkOpenBar';

/**
 * This control exists to prevent a trap: with a network open the map has quietly
 * stopped showing most organisations, and without an exit the only way back is a
 * page reload. So these tests are about the escape being REACHABLE, not about
 * how it looks.
 */
/** A network state object, as useNetworkLayer would hand it over. */
const net = (over: Partial<Parameters<typeof NetworkOpenBar>[0]['network']> = {}) => ({
  openNetworkId: 'hdsa',
  openName: 'HDSA',
  openCount: 26,
  closeNetwork: vi.fn(),
  ...over,
});

describe('NetworkOpenBar', () => {
  afterEach(cleanup);

  it('renders NOTHING when no network is open, so the ordinary map is unchanged', () => {
    const { container } = render(<NetworkOpenBar network={net({ openNetworkId: null })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('names the network, so the changed map is explained rather than mysterious', () => {
    render(<NetworkOpenBar network={net()} />);
    expect(screen.getByText('HDSA')).toBeInTheDocument();
    expect(screen.getByText('26 locations')).toBeInTheDocument();
  });

  it('closes on click', () => {
    const closeNetwork = vi.fn();
    render(<NetworkOpenBar network={net({ closeNetwork })} />);
    fireEvent.click(screen.getByRole('button', { name: /close hdsa/i }));
    expect(closeNetwork).toHaveBeenCalledTimes(1);
  });

  it('is reachable and labelled for a keyboard and a screen reader', () => {
    // The exit is the whole point, so it must be a real button with a label that
    // says where it goes, not an icon a screen reader announces as "button".
    render(<NetworkOpenBar network={net()} />);
    const button = screen.getByRole('button', {
      name: 'Close HDSA and return to the full map',
    });
    expect(button).toBeInTheDocument();
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it('still offers an exit when the hub name has not resolved', () => {
    // The feed may not carry the hub yet. A nameless bar is fine; a missing exit
    // is not, so the control must never depend on the name being present.
    const closeNetwork = vi.fn();
    render(<NetworkOpenBar network={net({ openName: null, openCount: 3, closeNetwork })} />);
    fireEvent.click(screen.getByRole('button', { name: /close this network/i }));
    expect(closeNetwork).toHaveBeenCalledTimes(1);
  });

  it('says location, singular, for a network of one', () => {
    render(<NetworkOpenBar network={net({ openName: 'Small Net', openCount: 1 })} />);
    expect(screen.getByText('1 location')).toBeInTheDocument();
  });

  it('announces politely, because the viewer caused this by clicking', () => {
    render(<NetworkOpenBar network={net()} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('carries the shared glass chrome rather than a parallel token set', () => {
    // The map chrome rules require discoveryGlassPanel on every floating control
    // and forbid a second glass token system.
    render(<NetworkOpenBar network={net()} />);
    const status = screen.getByRole('status');
    expect(status.className).toContain('discoveryGlassPanel');
    expect(status.className).toContain('discoveryGlassPill');
  });

  it('trims a whitespace-only name to the fallback rather than rendering blank', () => {
    render(<NetworkOpenBar network={net({ openName: '   ', openCount: 2 })} />);
    expect(screen.getByRole('button', { name: /close this network/i })).toBeInTheDocument();
  });
});
