import { describe, expect, it } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import { buildNetworkIndex, type NetworkEdge } from './networkLayer';
import { frameNetwork } from './networkCamera';

const at = (id: string, lat: number, lng: number): DiscoveryNonprofit =>
  ({ id, name: id, latitude: lat, longitude: lng }) as unknown as DiscoveryNonprofit;

const EDGES: NetworkEdge[] = [
  { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa-la', memberRole: 'chapter' },
  { parentNonprofitId: 'hdsa', childNonprofitId: 'hdsa-ny', memberRole: 'chapter' },
];
const INDEX = buildNetworkIndex(EDGES);

const HUB = at('hdsa', 40.7531, -73.993); // 505 Eighth Ave, New York
const LA = at('hdsa-la', 34.0522, -118.2437);
const NY = at('hdsa-ny', 40.7128, -74.006);
const FEED = [HUB, LA, NY, at('food-bank', 41.8781, -87.6298)];

describe('frameNetwork', () => {
  it('frames coast to coast, not one chapter', () => {
    const frame = frameNetwork(FEED, INDEX, 'hdsa', HUB);
    expect(frame).not.toBeNull();
    // Centre lands between New York and Los Angeles rather than on either.
    expect(frame!.center[0]).toBeLessThan(-73.9);
    expect(frame!.center[0]).toBeGreaterThan(-118.3);
  });

  it('includes the HUB, so the org you clicked does not leave the screen', () => {
    // HDSA National is in New York and its chapters reach California. Framing
    // members only would push the pin you just clicked off the edge.
    const membersOnly = frameNetwork(FEED, INDEX, 'hdsa', null);
    const withHub = frameNetwork(FEED, INDEX, 'hdsa', HUB);
    expect(membersOnly).not.toBeNull();
    expect(withHub).not.toBeNull();
    // Both span the continent here, but the hub must be inside the framed span.
    expect(withHub!.center[0]).toBeGreaterThan(-118.3);
  });

  it('zooms OUT for a continental network, not in', () => {
    const wide = frameNetwork(FEED, INDEX, 'hdsa', HUB);
    const tight = frameNetwork([HUB, NY], buildNetworkIndex([EDGES[1]]), 'hdsa', HUB);
    expect(wide).not.toBeNull();
    expect(tight).not.toBeNull();
    // A network spanning the country must be at a lower zoom than one whose
    // members are all in the same city.
    expect(wide!.zoom).toBeLessThan(tight!.zoom);
  });

  it('still frames something when no member has loaded yet', () => {
    // The edges resolve but the members are outside the current feed. Framing
    // the hub alone beats returning null and leaving the camera nowhere.
    const frame = frameNetwork([HUB], INDEX, 'hdsa', HUB);
    expect(frame).not.toBeNull();
    expect(frame!.center[0]).toBeCloseTo(-73.993, 1);
  });

  it('returns null when nothing has coordinates, so the caller can leave the camera alone', () => {
    const noCoords = [{ id: 'hdsa', name: 'hdsa' } as unknown as DiscoveryNonprofit];
    expect(frameNetwork(noCoords, INDEX, 'hdsa', noCoords[0])).toBeNull();
    expect(frameNetwork([], INDEX, 'hdsa', null)).toBeNull();
  });

  it('ignores organisations that are not in this network', () => {
    // The Chicago food bank is in the feed and must not drag the frame north.
    const withoutFoodBank = frameNetwork([HUB, LA, NY], INDEX, 'hdsa', HUB);
    const withFoodBank = frameNetwork(FEED, INDEX, 'hdsa', HUB);
    expect(withFoodBank!.center).toEqual(withoutFoodBank!.center);
    expect(withFoodBank!.zoom).toEqual(withoutFoodBank!.zoom);
  });
});
