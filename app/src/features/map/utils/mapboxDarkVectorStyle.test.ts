/**
 * These predicates are asserted against the MEASURED layer inventory of
 * satellite-streets-v12 (`mapboxStyleCensus.ts`), not against layer objects the
 * test invents.
 *
 * That distinction is the entire point of this file. The previous suite passed
 * every run while two predicates matched nothing in the real style: the
 * fill/fill-extrusion/hillshade branch (the style has none of those types) and
 * the place-label pattern (v12 names city labels `settlement-*`, not `place-*`).
 * Both tests asserted on hand-written objects like
 * `{ id: 'national-park', type: 'fill' }`, which exist nowhere but in the test,
 * so they proved the regex worked and nothing about the map.
 *
 * A predicate that matches nothing real now fails here.
 */

import { describe, it, expect } from 'vitest';

import { shouldHideMapboxLayer, shouldStylePlaceLabel } from './mapboxDarkVectorStyle';
import { SATELLITE_STREETS_V12_LAYERS } from './mapboxStyleCensus';

const census = SATELLITE_STREETS_V12_LAYERS;
const idsOf = (pred: (l: { id: string; type: string }) => boolean) =>
  census.filter(pred).map((l) => l.id);

describe('census integrity', () => {
  it('matches the shape measured from the Styles API on 2026-08-16', () => {
    const byType = census.reduce<Record<string, number>>((acc, l) => {
      acc[l.type] = (acc[l.type] ?? 0) + 1;
      return acc;
    }, {});
    expect(byType).toEqual({ background: 1, raster: 1, line: 64, symbol: 20 });
  });
});

describe('shouldHideMapboxLayer, against the real style', () => {
  it('hides every road, bridge and tunnel line', () => {
    const roadish = census.filter(
      (l) => l.type === 'line' && /^(road-|bridge-|tunnel-)/.test(l.id),
    );
    expect(roadish.length).toBeGreaterThan(50);
    expect(roadish.every(shouldHideMapboxLayer)).toBe(true);
  });

  it('hides admin boundary lines, which draw the jurisdiction grid', () => {
    const admin = census.filter((l) => l.id.startsWith('admin-'));
    expect(admin.map((l) => l.id)).toContain('admin-0-boundary-disputed');
    expect(admin.every(shouldHideMapboxLayer)).toBe(true);
  });

  it('hides POI, transit, ferry, airport and water labels', () => {
    for (const id of [
      'poi-label',
      'transit-label',
      'ferry-aerialway-label',
      'airport-label',
      'waterway-label',
      'water-line-label',
      'water-point-label',
      'natural-line-label',
      'natural-point-label',
    ]) {
      const layer = census.find((l) => l.id === id);
      expect(layer, `${id} missing from the census`).toBeDefined();
      expect(shouldHideMapboxLayer(layer!), `${id} should be hidden`).toBe(true);
    }
  });

  it('keeps the satellite raster and the background', () => {
    expect(shouldHideMapboxLayer({ id: 'satellite', type: 'raster' })).toBe(false);
    expect(shouldHideMapboxLayer({ id: 'background', type: 'background' })).toBe(false);
  });

  it('keeps every place label it is meant to style', () => {
    const kept = idsOf((l) => !shouldHideMapboxLayer(l) && l.type === 'symbol');
    expect(kept.sort()).toEqual([
      'continent-label',
      'country-label',
      'settlement-major-label',
      'settlement-minor-label',
      'settlement-subdivision-label',
      'state-label',
    ]);
  });

  it('the fill branch matches NOTHING in the shipped style, and that is recorded', () => {
    // Not a bug, and not a reason to delete the branch. It is insurance against
    // a style swap. The assertion exists so the day it starts matching, or the
    // day someone re-writes the header claiming fills cause a washout, this
    // fails and points them at the census instead of at a guess.
    const fillLike = census.filter((l) => ['fill', 'fill-extrusion', 'hillshade'].includes(l.type));
    expect(fillLike).toEqual([]);
  });
});

describe('shouldStylePlaceLabel, against the real style', () => {
  it('styles the CITY labels, which v12 names settlement-*', () => {
    // The regression this file was rewritten for. The old pattern expected
    // `place-*` (Streets v8) and reached none of these.
    for (const id of [
      'settlement-major-label',
      'settlement-minor-label',
      'settlement-subdivision-label',
    ]) {
      expect(shouldStylePlaceLabel({ id, type: 'symbol' }), id).toBe(true);
    }
  });

  it('still styles state, country and continent labels', () => {
    for (const id of ['state-label', 'country-label', 'continent-label']) {
      expect(shouldStylePlaceLabel({ id, type: 'symbol' }), id).toBe(true);
    }
  });

  it('styles every symbol layer that survives hiding, and no other', () => {
    // The two predicates must agree: anything kept visible is a place label we
    // restyle, or it is unreadable cream-less text over satellite imagery.
    const keptSymbols = idsOf((l) => l.type === 'symbol' && !shouldHideMapboxLayer(l));
    const styled = idsOf(shouldStylePlaceLabel);
    expect(styled.sort()).toEqual(keptSymbols.sort());
  });

  it('does not style non-symbol layers that happen to match the name', () => {
    expect(shouldStylePlaceLabel({ id: 'state-boundary', type: 'line' })).toBe(false);
  });
});
