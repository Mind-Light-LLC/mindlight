import { describe, expect, it } from 'vitest';
import type { PublicMapItemRow } from '@api/domains/publicMap';
import type { DiscoveryNonprofit } from '../types';
import { acceptsLiveDonations, getGivingMethodLabels } from './givingSignal';
import { mapPublicMapRowToDiscovery } from './publicMapFeed';

const baseRow = {
  id: 'item-1',
  nonprofit_id: 'np-1',
  item_type: 'nonprofit_hq',
  source_id: 'np-1',
  latitude: 34.05,
  longitude: -118.24,
  title: 'Helping Hands',
  summary: null,
  sort_priority: 0,
  metadata: {},
  last_activity_at: null,
} as unknown as PublicMapItemRow;

describe('publicMapFeed giving signal', () => {
  it('maps accepts_donations and giving_methods off projection metadata', () => {
    const row = {
      ...baseRow,
      metadata: {
        category: 'Education',
        accepts_donations: true,
        giving_methods: ['card', 'wallet', 'bank', 'cashapp'],
      },
    } as unknown as PublicMapItemRow;
    const np = mapPublicMapRowToDiscovery(row);
    expect(np.accepts_donations).toBe(true);
    expect(np.giving_methods).toEqual(['card', 'wallet', 'bank', 'cashapp']);
  });

  it('treats missing metadata (migration not applied yet) as no signal', () => {
    const np = mapPublicMapRowToDiscovery(baseRow);
    expect(np.accepts_donations).toBe(false);
    expect(np.giving_methods).toEqual([]);
    expect(acceptsLiveDonations(np)).toBe(false);
  });
});

describe('getGivingMethodLabels', () => {
  it('labels donor-recognizable rails and drops unknown or unlabeled keys', () => {
    const np = {
      accepts_donations: true,
      giving_methods: ['card', 'wallet', 'bank', 'cashapp', 'link', 'mystery'],
    } as unknown as DiscoveryNonprofit;
    expect(getGivingMethodLabels(np)).toEqual([
      'Card',
      'Apple / Google Pay',
      'Bank transfer',
      'Cash App',
    ]);
  });

  it('returns nothing when the org cannot take donations, whatever the list says', () => {
    const np = {
      accepts_donations: false,
      giving_methods: ['card'],
    } as unknown as DiscoveryNonprofit;
    expect(getGivingMethodLabels(np)).toEqual([]);
  });

  it('never lights a global viewing-only partner, even with a server signal', () => {
    const np = {
      accepts_donations: true,
      giving_methods: ['card'],
      operating_scale: 'global',
    } as unknown as DiscoveryNonprofit;
    expect(acceptsLiveDonations(np)).toBe(false);
    expect(getGivingMethodLabels(np)).toEqual([]);
  });
});
