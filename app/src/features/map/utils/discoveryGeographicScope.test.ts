import { describe, expect, it, vi } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import {
  filterNonprofitsForDensityTier,
  getExplicitOperatingScale,
  isOperatingScaleVisibleAtTier,
  resolveMapOperatingScale,
} from './discoveryGeographicScope';
import { densityTierFromMapZoom } from './discoveryMapManifest';

describe('discoveryGeographicScope', () => {
  it('resolves global from explicit operating_scale', () => {
    const np = { id: '1', operating_scale: 'global' } satisfies DiscoveryNonprofit;
    expect(getExplicitOperatingScale(np)).toBe('global');
    expect(isOperatingScaleVisibleAtTier('global', 'global')).toBe(true);
    expect(isOperatingScaleVisibleAtTier('global', 'local')).toBe(false);
  });

  it('excludes orgs without explicit operating_scale', () => {
    const inferredOnly = {
      id: 'x',
      service_geography: 'national',
      latitude: 40,
      longitude: -74,
    } satisfies DiscoveryNonprofit;
    expect(getExplicitOperatingScale(inferredOnly)).toBeNull();
    const list = filterNonprofitsForDensityTier([inferredOnly], 'national', {
      coords: [-74, 40],
    });
    expect(list).toHaveLength(0);
  });

  it('filters local nonprofits at the local tier', () => {
    const local = {
      id: 'a',
      operating_scale: 'local',
      latitude: 34,
      longitude: -118,
    } satisfies DiscoveryNonprofit;
    const global = {
      id: 'b',
      operating_scale: 'global',
      latitude: 51,
      longitude: 0,
    } satisfies DiscoveryNonprofit;
    const list = filterNonprofitsForDensityTier([local, global], 'local', {
      coords: [-118, 34],
    });
    expect(list.map((n) => n.id)).toEqual(['a']);
  });

  it('resolveMapOperatingScale treats non-US HQ as global when worldwide flag is on', () => {
    vi.stubEnv('VITE_MAP_WORLDWIDE_NONPROFITS', 'true');
    const toronto = {
      id: 'ca-1',
      country: 'CA',
      latitude: 43.65,
      longitude: -79.38,
    } satisfies DiscoveryNonprofit;
    expect(resolveMapOperatingScale(toronto)).toBe('global');
    const list = filterNonprofitsForDensityTier([toronto], 'global', { coords: [-98, 39] });
    expect(list.map((n) => n.id)).toEqual(['ca-1']);
    vi.unstubAllEnvs();
  });

  it('maps zoom to density tier bands', () => {
    expect(densityTierFromMapZoom(1.5)).toBe('global');
    expect(densityTierFromMapZoom(3)).toBe('national');
    expect(densityTierFromMapZoom(5)).toBe('regional');
    expect(densityTierFromMapZoom(9)).toBe('local');
  });
});
