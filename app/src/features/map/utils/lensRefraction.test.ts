import { describe, expect, it } from 'vitest';
import {
  DISCOVERY_LENS_FILTER_ID,
  DISCOVERY_LENS_RIM_MASK,
  resolveDiscoveryLensMode,
} from './lensRefraction';

describe('resolveDiscoveryLensMode', () => {
  it('refracts only where the engine exposes userAgentData (Blink)', () => {
    expect(resolveDiscoveryLensMode({ userAgentData: { brands: [] } })).toBe('refract');
  });

  it('falls back to frost on WebKit and Gecko, which carry no userAgentData', () => {
    expect(resolveDiscoveryLensMode({})).toBe('frost');
    expect(resolveDiscoveryLensMode({ userAgentData: undefined })).toBe('frost');
  });

  it('fails closed with no navigator at all (SSR, tests)', () => {
    expect(resolveDiscoveryLensMode(null)).toBe('frost');
    expect(resolveDiscoveryLensMode(undefined)).toBe('frost');
  });

  it('ships a rim mask the filter can load inline, dark centre to bright edge', () => {
    expect(DISCOVERY_LENS_FILTER_ID).toBe('discovery-lens-refraction');
    expect(DISCOVERY_LENS_RIM_MASK.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    const svg = decodeURIComponent(DISCOVERY_LENS_RIM_MASK.split(',', 2)[1] ?? '');
    expect(svg).toContain('preserveAspectRatio="none"');
    expect(svg).toContain('stop-color="#000"');
    expect(svg).toContain('stop-color="#fff"');
  });
});
