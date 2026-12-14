import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import {
  buildMarkerHoverCardViewModel,
  createMarkerHoverCardController,
  MARKER_HOVER_CARD_ENTER_DELAY_MS,
  MARKER_HOVER_CARD_GRACE_MS,
} from './markerHoverCard';

const STYLES = {
  card: 'card',
  visible: 'cardVisible',
  name: 'name',
  metaRow: 'meta',
  category: 'category',
  place: 'place',
  verified: 'verifiedBadge',
  cta: 'cta',
};

const LABELS = { verified: 'Verified', clickToView: 'Click to view' };

function makeNonprofit(overrides: Partial<DiscoveryNonprofit> = {}): DiscoveryNonprofit {
  return {
    id: 'np-1',
    name: 'River Cleanup Coalition',
    category: 'Environment',
    city: 'Austin',
    state: 'TX',
    verification_status: 'fully_verified',
    ...overrides,
  } as DiscoveryNonprofit;
}

describe('buildMarkerHoverCardViewModel', () => {
  it('formats city/state and only marks truly verified orgs', () => {
    const vm = buildMarkerHoverCardViewModel(makeNonprofit());
    expect(vm.name).toBe('River Cleanup Coalition');
    expect(vm.place).toBe('Austin, TX');
    expect(vm.verified).toBe(true);
  });

  it('never renders a verified badge for partner/plan or partial statuses', () => {
    expect(
      buildMarkerHoverCardViewModel(makeNonprofit({ verification_status: 'email_verified' }))
        .verified,
    ).toBe(false);
    expect(
      buildMarkerHoverCardViewModel(makeNonprofit({ verification_status: null })).verified,
    ).toBe(false);
  });

  it('falls back to location, then hides the place row entirely', () => {
    expect(
      buildMarkerHoverCardViewModel(
        makeNonprofit({ city: null, state: null, location: 'Gulf Coast' }),
      ).place,
    ).toBe('Gulf Coast');
    expect(
      buildMarkerHoverCardViewModel(makeNonprofit({ city: null, state: null, location: null }))
        .place,
    ).toBeNull();
  });
});

describe('createMarkerHoverCardController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  function setup(nonprofit: DiscoveryNonprofit = makeNonprofit()) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const wrap = document.createElement('div');
    const markerEl = document.createElement('button');
    wrap.appendChild(markerEl);
    container.appendChild(wrap);
    const onSelect = vi.fn();
    const onOpenFullPage = vi.fn();
    const controller = createMarkerHoverCardController({
      getContainer: () => container,
      getLabels: () => LABELS,
      styles: STYLES,
      onSelect,
      onOpenFullPage,
    });
    controller.bindMarker(markerEl, nonprofit);
    return { container, markerEl, controller, onSelect, onOpenFullPage };
  }

  const visibleCard = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('.card.cardVisible');

  it('waits the enter delay before showing, then renders the org glance', () => {
    const { container, markerEl } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS - 1);
    expect(visibleCard(container)).toBeNull();

    vi.advanceTimersByTime(1);
    const card = visibleCard(container);
    expect(card).not.toBeNull();
    expect(card?.querySelector('.name')?.textContent).toBe('River Cleanup Coalition');
    expect(card?.querySelector('.category')?.textContent).toBe('Environment');
    expect(card?.querySelector('.place')?.textContent).toBe('Austin, TX');
    expect(card?.querySelector('.verifiedBadge')?.textContent).toBe('Verified');
    expect(card?.querySelector('.cta')?.textContent).toBe('Click to view');
  });

  it('never flashes a card when the cursor only sweeps across the pin', () => {
    const { container, markerEl } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(40);
    markerEl.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(5000);
    expect(visibleCard(container)).toBeNull();
  });

  it('grace period bridges the gap from the coin to the card and back', () => {
    const { container, markerEl } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    const card = visibleCard(container);
    expect(card).not.toBeNull();

    // Leaving the pin does not dismiss immediately...
    markerEl.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_GRACE_MS - 1);
    expect(visibleCard(container)).not.toBeNull();

    // ...and entering the card cancels the hide.
    card?.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(5000);
    expect(visibleCard(container)).not.toBeNull();

    // Leaving the card hides after the same grace.
    card?.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_GRACE_MS);
    expect(visibleCard(container)).toBeNull();
  });

  it('card body click selects the org (profile sheet path) and hides', () => {
    const { container, markerEl, onSelect } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    const card = visibleCard(container);
    card?.dispatchEvent(new MouseEvent('click'));
    expect(onSelect).toHaveBeenCalledWith('np-1');
    expect(visibleCard(container)).toBeNull();
  });

  it('CTA click opens the full public page, not the sheet', () => {
    const { container, markerEl, onSelect, onOpenFullPage } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    const cta = container.querySelector<HTMLButtonElement>('.cta');
    cta?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onOpenFullPage).toHaveBeenCalledTimes(1);
    expect(onOpenFullPage.mock.calls[0][0].id).toBe('np-1');
    expect(onSelect).not.toHaveBeenCalled();
    expect(visibleCard(container)).toBeNull();
  });

  it('omits the verified badge when the org is not actually verified', () => {
    const { container, markerEl } = setup(makeNonprofit({ verification_status: 'email_verified' }));
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    expect(visibleCard(container)).not.toBeNull();
    expect(container.querySelector('.verifiedBadge')).toBeNull();
  });

  it('hides when the hovered marker is removed from the map', () => {
    const { container, markerEl, controller } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    expect(visibleCard(container)).not.toBeNull();
    controller.notifyMarkerRemoved('np-1');
    expect(visibleCard(container)).toBeNull();
  });

  it('pin click hides the card so it never lingers over the profile sheet', () => {
    const { container, markerEl } = setup();
    markerEl.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(MARKER_HOVER_CARD_ENTER_DELAY_MS);
    expect(visibleCard(container)).not.toBeNull();
    markerEl.dispatchEvent(new MouseEvent('click'));
    expect(visibleCard(container)).toBeNull();
  });
});
