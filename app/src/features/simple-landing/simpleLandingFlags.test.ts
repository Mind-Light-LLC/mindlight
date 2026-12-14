import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSimplifiedLandingEnabled } from './simpleLandingFlags';

describe('isSimplifiedLandingEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults ON when the env var is unset', () => {
    vi.stubEnv('VITE_SIMPLIFIED_LANDING_FLOW', undefined);
    expect(isSimplifiedLandingEnabled()).toBe(true);
  });

  it('stays ON for the historical =1 value', () => {
    vi.stubEnv('VITE_SIMPLIFIED_LANDING_FLOW', '1');
    expect(isSimplifiedLandingEnabled()).toBe(true);
  });

  it('opts out only for an explicit =0', () => {
    vi.stubEnv('VITE_SIMPLIFIED_LANDING_FLOW', '0');
    expect(isSimplifiedLandingEnabled()).toBe(false);
  });
});
