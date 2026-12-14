import { describe, expect, it } from 'vitest';
import {
  buildSemanticMapSearchRequest,
  IDLE_SEMANTIC_SEARCH_STATE,
  isSemanticQueryEligible,
  isSemanticStateUsable,
  isUsableBounds,
  parseSemanticMapMatches,
  semanticScoreFor,
  SEMANTIC_SEARCH_MATCH_COUNT,
  SEMANTIC_SEARCH_THRESHOLD,
  toSemanticMatchMap,
} from './semanticMapSearch';

describe('semantic map search request', () => {
  it('never spends an embedding on a query too short to carry intent', () => {
    expect(isSemanticQueryEligible('')).toBe(false);
    expect(isSemanticQueryEligible('  ')).toBe(false);
    expect(isSemanticQueryEligible('fo')).toBe(false);
    expect(isSemanticQueryEligible('food')).toBe(true);
    // Whitespace is not intent.
    expect(isSemanticQueryEligible('  a  ')).toBe(false);
  });

  it('sends the map action and the tuned search knobs', () => {
    const body = buildSemanticMapSearchRequest('food insecurity in kids', null);
    expect(body.action).toBe('map');
    expect(body.query).toBe('food insecurity in kids');
    expect(body.count).toBe(SEMANTIC_SEARCH_MATCH_COUNT);
    expect(body.threshold).toBe(SEMANTIC_SEARCH_THRESHOLD);
    expect(body.bbox).toBeUndefined();
  });

  it('attaches the viewport window only when all four edges are real and ordered', () => {
    expect(isUsableBounds(null)).toBe(false);
    expect(isUsableBounds({ minLat: 41, maxLat: 40, minLng: -75, maxLng: -73 })).toBe(false);
    expect(isUsableBounds({ minLat: 40, maxLat: 41, minLng: -75, maxLng: -181 })).toBe(false);
    expect(isUsableBounds({ minLat: Number.NaN, maxLat: 41, minLng: -75, maxLng: -73 })).toBe(
      false,
    );

    const body = buildSemanticMapSearchRequest('shelter', {
      minLat: 40,
      maxLat: 41,
      minLng: -75,
      maxLng: -73,
    });
    expect(body.bbox).toEqual({ min_lat: 40, max_lat: 41, min_lng: -75, max_lng: -73 });
  });
});

describe('semantic map search response', () => {
  it('fails closed on anything it does not recognise', () => {
    // An unreadable payload must never narrow the map: that would render as
    // "no organization does that" rather than as a broken call.
    expect(parseSemanticMapMatches(null)).toEqual([]);
    expect(parseSemanticMapMatches({})).toEqual([]);
    expect(parseSemanticMapMatches({ matches: 'nope' })).toEqual([]);
    expect(parseSemanticMapMatches({ matches: [{ similarity: 0.9 }] })).toEqual([]);
  });

  it('reads ids and similarity, defaulting a missing score rather than dropping the row', () => {
    const matches = parseSemanticMapMatches({
      matches: [{ nonprofit_id: 'org-a', similarity: 0.82 }, { nonprofit_id: 'org-b' }],
    });
    expect(matches).toEqual([
      { nonprofitId: 'org-a', similarity: 0.82 },
      { nonprofitId: 'org-b', similarity: 0 },
    ]);
  });

  it('keeps the strongest score when an org appears twice', () => {
    const map = toSemanticMatchMap([
      { nonprofitId: 'org-a', similarity: 0.4 },
      { nonprofitId: 'org-a', similarity: 0.9 },
    ]);
    expect(map.get('org-a')).toBe(0.9);
  });
});

describe('matching a feed row to a semantic result', () => {
  it('matches on the ORG id, which is not the map item id', () => {
    // A public_map_items row's `id` is the pin; the org it belongs to is
    // `nonprofit_id`, surfaced as profileRouteNonprofitId. The RPC returns the
    // ORG id, so an HQ pin only matches through the second one.
    const matches = new Map([['org-7', 0.77]]);
    expect(semanticScoreFor(matches, { id: 'pin-1', profileRouteNonprofitId: 'org-7' })).toBe(0.77);
    expect(semanticScoreFor(matches, { id: 'pin-1', profileRouteNonprofitId: 'org-8' })).toBeNull();
    // Feeds that key rows by org id directly still match.
    expect(semanticScoreFor(matches, { id: 'org-7' })).toBe(0.77);
  });
});

describe('staleness', () => {
  it('refuses results that answer a different query', () => {
    const ready = { status: 'ready' as const, query: 'food', matches: new Map([['a', 0.5]]) };
    expect(isSemanticStateUsable(ready, 'food')).toBe(true);
    expect(isSemanticStateUsable(ready, ' food ')).toBe(true);
    expect(isSemanticStateUsable(ready, 'food bank')).toBe(false);
    expect(isSemanticStateUsable(IDLE_SEMANTIC_SEARCH_STATE, '')).toBe(false);
    expect(
      isSemanticStateUsable({ status: 'failed', query: 'food', matches: new Map() }, 'food'),
    ).toBe(false);
  });
});
