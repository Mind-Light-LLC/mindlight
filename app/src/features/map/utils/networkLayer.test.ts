import { describe, expect, it } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import {
  applyNetworkLayer,
  buildNetworkIndex,
  isNetworkHub,
  isPinVisibleInNetworkLayer,
  memberCount,
  membersInFeed,
  orgIdOf,
  type NetworkEdge,
} from './networkLayer';

const pin = (id: string, routed?: string): DiscoveryNonprofit =>
  ({
    id,
    name: id,
    latitude: 40,
    longitude: -73,
    ...(routed ? { profileRouteNonprofitId: routed } : {}),
  }) as unknown as DiscoveryNonprofit;

/** HDSA plus one unrelated network, so cross-network leakage is testable. */
const EDGES: NetworkEdge[] = [
  { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa-la', memberRole: 'chapter' },
  { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa-nj', memberRole: 'chapter' },
  { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa-tx', memberRole: 'affiliate' },
  { parentNonprofitId: 'redcross', childNonprofitId: 'redcross-ny', memberRole: 'chapter' },
];

const INDEX = buildNetworkIndex(EDGES);
const FEED = [
  pin('hdsa'),
  pin('hdsa-la'),
  pin('hdsa-nj'),
  pin('hdsa-tx'),
  pin('redcross'),
  pin('redcross-ny'),
  pin('food-bank'),
];

describe('buildNetworkIndex', () => {
  it('indexes both directions', () => {
    expect(INDEX.parentOf.get('hdsa-la')).toBe('hdsa');
    expect(INDEX.membersOf.get('hdsa')).toEqual(['hdsa-la', 'hdsa-nj', 'hdsa-tx']);
  });

  it('drops a self-edge rather than hiding a hub under itself', () => {
    // The database refuses to store one, but this index is also built from API
    // responses. A self-edge here would make the hub its own parent, so the
    // suppression below would hide it whenever its own network was closed:
    // an organisation vanishing from the map with no error anywhere.
    const idx = buildNetworkIndex([
      { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa', memberRole: 'chapter' },
    ]);
    expect(idx.parentOf.size).toBe(0);
    expect(isPinVisibleInNetworkLayer(pin('hdsa'), { index: idx, openNetworkId: null })).toBe(true);
  });

  it('keeps the first parent when a child is claimed twice', () => {
    // One active parent is a database constraint. This keeps the client's answer
    // deterministic rather than dependent on iteration order if that changes.
    const idx = buildNetworkIndex([
      { parentNonprofitId: 'hdsa', childNonprofitId: 'shared', memberRole: 'chapter' },
      { parentNonprofitId: 'redcross', childNonprofitId: 'shared', memberRole: 'chapter' },
    ]);
    expect(idx.parentOf.get('shared')).toBe('hdsa');
    expect(idx.membersOf.get('redcross')).toBeUndefined();
  });

  it('ignores malformed edges instead of throwing', () => {
    const idx = buildNetworkIndex([
      { parentNonprofitId: '', childNonprofitId: 'x', memberRole: 'chapter' },
      { parentNonprofitId: 'y', childNonprofitId: '', memberRole: 'chapter' },
    ] as NetworkEdge[]);
    expect(idx.parentOf.size).toBe(0);
  });
});

describe('hub identity', () => {
  it('counts members and identifies a hub', () => {
    expect(memberCount(INDEX, 'hdsa')).toBe(3);
    expect(isNetworkHub(INDEX, 'hdsa')).toBe(true);
  });

  it('a member is not itself a hub', () => {
    expect(isNetworkHub(INDEX, 'hdsa-la')).toBe(false);
  });

  it('an unrelated org is not a hub', () => {
    expect(isNetworkHub(INDEX, 'food-bank')).toBe(false);
    expect(memberCount(INDEX, null)).toBe(0);
  });
});

describe('orgIdOf', () => {
  it('prefers the routed organisation id over the pin id', () => {
    // Workspace pins are namespaced (hq:, loc:, evt:) and projection pins carry
    // a row id, so neither is the organisation.
    expect(orgIdOf(pin('hq:hdsa', 'hdsa'))).toBe('hdsa');
    expect(orgIdOf(pin('loc:abc123', 'hdsa-la'))).toBe('hdsa-la');
  });

  it('falls back to the pin id for the legacy feed', () => {
    expect(orgIdOf(pin('hdsa'))).toBe('hdsa');
  });
});

describe('suppression', () => {
  it('hides every member while no network is open', () => {
    const visible = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: null });
    expect(visible.map((p) => p.id)).toEqual(['hdsa', 'redcross', 'food-bank']);
  });

  it('reveals only the opened network, never a sibling network', () => {
    // The bug a naive "show members when any network is open" would ship.
    const visible = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: 'hdsa' });
    expect(visible.map((p) => p.id)).toEqual([
      'hdsa',
      'hdsa-la',
      'hdsa-nj',
      'hdsa-tx',
      'redcross',
      'food-bank',
    ]);
    expect(visible.map((p) => p.id)).not.toContain('redcross-ny');
  });

  it('keeps the hub visible while its own network is open, so there is a way back', () => {
    const visible = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: 'hdsa' });
    expect(visible.map((p) => p.id)).toContain('hdsa');
  });

  it('never suppresses an organisation that belongs to no network', () => {
    for (const open of [null, 'hdsa', 'redcross', 'nonexistent']) {
      const visible = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: open });
      expect(visible.map((p) => p.id)).toContain('food-bank');
    }
  });

  it('is GEOGRAPHY-FREE, which the Discovery Map rules require', () => {
    // "The window is the query": eligibility is deliberately geography-free and
    // the viewport is the ONLY geographic gate. This predicate takes no
    // coordinates, no bounds and no zoom, so it cannot hide an organisation by
    // place. Two chapters on opposite coasts are suppressed identically.
    const east = { ...pin('hdsa-nj'), latitude: 40.7, longitude: -74.0 };
    const west = { ...pin('hdsa-la'), latitude: 34.0, longitude: -118.2 };
    const closed = { index: INDEX, openNetworkId: null };
    expect(isPinVisibleInNetworkLayer(east as DiscoveryNonprofit, closed)).toBe(false);
    expect(isPinVisibleInNetworkLayer(west as DiscoveryNonprofit, closed)).toBe(false);
    const open = { index: INDEX, openNetworkId: 'hdsa' };
    expect(isPinVisibleInNetworkLayer(east as DiscoveryNonprofit, open)).toBe(true);
    expect(isPinVisibleInNetworkLayer(west as DiscoveryNonprofit, open)).toBe(true);
  });

  it('suppresses by membership, not by zoom or distance', () => {
    // A network is true at every zoom. Two calls with identical inputs must
    // agree; nothing about the camera is an input here.
    const a = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: null });
    const b = applyNetworkLayer(FEED, { index: INDEX, openNetworkId: null });
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
  });

  it('resolves membership through the routed id, not the pin id', () => {
    const namespaced = [
      pin('hq:hdsa', 'hdsa'),
      pin('hq:hdsa-la', 'hdsa-la'),
      pin('x', 'food-bank'),
    ];
    const visible = applyNetworkLayer(namespaced, { index: INDEX, openNetworkId: null });
    expect(visible.map((p) => p.id)).toEqual(['hq:hdsa', 'x']);
  });

  it('returns the SAME array when there is nothing to suppress', () => {
    // Identity matters: the map model memoizes on it, so a fresh array every
    // render would invalidate every downstream memo for no reason.
    const empty = buildNetworkIndex([]);
    expect(applyNetworkLayer(FEED, { index: empty, openNetworkId: null })).toBe(FEED);
  });

  it('returns the same array when a network is open and nothing is hidden', () => {
    const onlyHdsa = [pin('hdsa'), pin('food-bank')];
    expect(applyNetworkLayer(onlyHdsa, { index: INDEX, openNetworkId: null })).toBe(onlyHdsa);
  });
});

describe('membersInFeed', () => {
  it('returns the opened network members, for the camera', () => {
    expect(membersInFeed(FEED, INDEX, 'hdsa').map((p) => p.id)).toEqual([
      'hdsa-la',
      'hdsa-nj',
      'hdsa-tx',
    ]);
  });

  it('is empty for no open network, a non-hub, and an unknown id', () => {
    expect(membersInFeed(FEED, INDEX, null)).toEqual([]);
    expect(membersInFeed(FEED, INDEX, 'food-bank')).toEqual([]);
    expect(membersInFeed(FEED, INDEX, 'nope')).toEqual([]);
  });

  it('returns only members the feed actually carries', () => {
    // A member outside the current feed (filtered out, or not loaded) must not
    // fabricate a pin for the camera to frame.
    const partial = [pin('hdsa'), pin('hdsa-la')];
    expect(membersInFeed(partial, INDEX, 'hdsa').map((p) => p.id)).toEqual(['hdsa-la']);
  });
});
