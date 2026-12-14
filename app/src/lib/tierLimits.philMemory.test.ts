import { describe, expect, it } from 'vitest';
import { getPhilMemoryTierQuotaBytes } from './tierLimits';

describe('getPhilMemoryTierQuotaBytes', () => {
  it('returns free-tier bytes', () => {
    expect(getPhilMemoryTierQuotaBytes('free')).toBe(1048576);
  });

  it('returns pro-tier bytes', () => {
    expect(getPhilMemoryTierQuotaBytes('pro')).toBe(8388608);
  });

  it('returns verified-tier bytes', () => {
    expect(getPhilMemoryTierQuotaBytes('verified')).toBe(67108864);
  });

  it('maps aliases via manifest', () => {
    expect(getPhilMemoryTierQuotaBytes('discovery')).toBe(1048576);
    expect(getPhilMemoryTierQuotaBytes('verified_partner')).toBe(67108864);
  });
});
