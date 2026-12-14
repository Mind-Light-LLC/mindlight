import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DiscoveryCrisisAnswer } from './DiscoveryCrisisAnswer';
import {
  resolveCrisisCamera,
  type CrisisAnswerState,
  type CrisisEvent,
} from '../utils/crisisDiscovery';

/**
 * THE ZERO-COVERAGE DEMO PATH.
 *
 * Stated as a product requirement 2026-08-13: when we resolve a real disaster but have no
 * organizations working in that region, the map must STILL name the event and STILL fly
 * there. The point is to prove the engineering is sound and isolate the remaining problem
 * to onboarding, so an empty responder list must never look like a broken feature.
 *
 * That behavior is structural rather than incidental, and these tests exist to keep it
 * that way: `resolveCrisisCamera` takes the EVENT alone and has no access to the responder
 * list, so coverage cannot suppress the flight even by accident. A future refactor that
 * threads responders into the camera decision breaks these tests, which is the point.
 */

const EVENT: CrisisEvent = {
  headline: 'M6.8 earthquake near Bucaramanga, Colombia',
  eventType: 'earthquake',
  placeLabel: 'Santander, Colombia',
  countryCode: 'CO',
  occurredOn: '2026-08-11',
  bbox: { minLat: 6.5, maxLat: 7.6, minLng: -73.6, maxLng: -72.6 },
  centerLat: 7.1,
  centerLng: -73.1,
  sources: [{ title: 'Quake report', url: 'https://example.org/quake', publisher: 'example.org' }],
};

function stateWith(responders: CrisisAnswerState['responders']): CrisisAnswerState {
  return { status: 'ready', query: 'who is helping in colombia', event: EVENT, responders };
}

describe('zero coverage still flies and still explains', () => {
  it('produces a camera target from the event ALONE, with no responders in scope', () => {
    // The signature is the guarantee: there is no responder argument to consult, so an
    // empty corpus cannot cancel the flight.
    const camera = resolveCrisisCamera(EVENT);
    expect(camera).not.toBeNull();
    expect(camera?.center).toEqual([-73.1, 7.1]);
    expect(resolveCrisisCamera).toHaveLength(1);
  });

  it('renders the headline and sources when NOBODY is responding', () => {
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    expect(screen.getByText(/M6.8 earthquake near Bucaramanga/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /example.org/ })).toBeInTheDocument();
  });

  it('says WHY the list is empty rather than showing a bare empty panel', () => {
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    // "We found the disaster, we do not have organizations here yet" is a coverage
    // statement. An empty list with no sentence reads as a failed search.
    expect(
      screen.getByText(/No organizations on Mind Light are working here yet/i),
    ).toBeInTheDocument();
  });

  it('renders nothing at all when no event resolved, leaving ordinary search alone', () => {
    const { container } = render(
      <DiscoveryCrisisAnswer
        state={{ status: 'none', query: 'food banks in boston', event: null, responders: [] }}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('responder cards state their evidence', () => {
  const responder = {
    id: 'a',
    name: 'Relief One',
    description: null,
    category: null,
    city: 'Santa Barbara',
    state: 'CA',
    country: 'US',
    logoUrl: null,
    websiteUrl: null,
    donationUrl: null,
    acceptsLiveDonations: false,
    matchReason: 'mission_match' as const,
    responseSiteLabel: null,
  };

  it('labels a mission match as the weaker claim it is', () => {
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([responder])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    expect(screen.getByText(/Does this kind of relief work/i)).toBeInTheDocument();
    expect(screen.queryByText(/Working in the affected area/i)).not.toBeInTheDocument();
  });

  it('labels a response site as the stronger, checkable claim', () => {
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([
          {
            ...responder,
            matchReason: 'response_site',
            responseSiteLabel: 'Bucaramanga field site',
          },
        ])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    expect(screen.getByText(/Working in the affected area/i)).toBeInTheDocument();
    expect(screen.getByText(/Bucaramanga field site/)).toBeInTheDocument();
  });

  it('offers NO give button when we cannot actually take or route a gift', () => {
    // Today's real state for all 68 organizations. The card must not imply otherwise.
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([responder])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Give$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Give on their site/ })).not.toBeInTheDocument();
  });

  it('routes to the org own page when we hold a donation url', () => {
    render(
      <DiscoveryCrisisAnswer
        state={stateWith([{ ...responder, donationUrl: 'https://example.org/give' }])}
        onDismiss={vi.fn()}
        onSelectResponder={vi.fn()}
      />,
    );
    const link = screen.getByRole('link', { name: /Give on their site/ });
    expect(link).toHaveAttribute('href', 'https://example.org/give');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});
