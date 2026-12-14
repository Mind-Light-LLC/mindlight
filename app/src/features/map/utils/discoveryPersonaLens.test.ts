import { describe, expect, it } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import { isFollowedDiscoveryItem, resolveDiscoveryPersonaLens } from './discoveryPersonaLens';

describe('resolveDiscoveryPersonaLens', () => {
  it('returns funder for funder intent with no workspace', () => {
    expect(resolveDiscoveryPersonaLens({ account_intent: 'funder' })).toBe('funder');
    expect(resolveDiscoveryPersonaLens({ account_intent: 'funder', user_type: 'donor' })).toBe(
      'funder',
    );
  });

  it('returns null when a nonprofit workspace exists (workspace wins)', () => {
    expect(
      resolveDiscoveryPersonaLens({
        account_intent: 'funder',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-1' },
      }),
    ).toBeNull();
    expect(
      resolveDiscoveryPersonaLens({
        account_intent: 'funder',
        user_type: 'nonprofit_admin',
        nonprofit_id: 'np-1',
      }),
    ).toBeNull();
  });

  it('returns null for donor intent, null intent, empty profile, and null profile', () => {
    expect(resolveDiscoveryPersonaLens({ account_intent: 'donor' })).toBeNull();
    expect(resolveDiscoveryPersonaLens({ account_intent: null })).toBeNull();
    expect(resolveDiscoveryPersonaLens({})).toBeNull();
    expect(resolveDiscoveryPersonaLens(null)).toBeNull();
  });
});

describe('isFollowedDiscoveryItem', () => {
  const followed: ReadonlySet<string> = new Set(['org-1', 'host-7']);

  it('matches an HQ pin by id', () => {
    const hq = np({ id: 'org-1' });
    expect(isFollowedDiscoveryItem(hq, followed)).toBe(true);
  });

  it('matches a projection pin by profileRouteNonprofitId', () => {
    const projection = np({ id: 'map-item-42', profileRouteNonprofitId: 'host-7' });
    expect(isFollowedDiscoveryItem(projection, followed)).toBe(true);
  });

  it('never matches event or campaign items, even when the host org is followed', () => {
    const event = np({ id: 'evt-1', profileRouteNonprofitId: 'host-7', mapItemType: 'event' });
    const campaign = np({
      id: 'org-1',
      profileRouteNonprofitId: 'host-7',
      mapItemType: 'campaign',
    });
    expect(isFollowedDiscoveryItem(event, followed)).toBe(false);
    expect(isFollowedDiscoveryItem(campaign, followed)).toBe(false);
  });

  it('does not match explicit HQ pins outside the set', () => {
    const hq = np({ id: 'org-2', mapItemType: 'nonprofit_hq' });
    expect(isFollowedDiscoveryItem(hq, followed)).toBe(false);
  });

  it('matches nothing against an empty set', () => {
    expect(isFollowedDiscoveryItem(np({ id: 'org-1' }), new Set())).toBe(false);
  });
});

function np(partial: Partial<DiscoveryNonprofit> & { id: string }): DiscoveryNonprofit {
  return partial as DiscoveryNonprofit;
}
