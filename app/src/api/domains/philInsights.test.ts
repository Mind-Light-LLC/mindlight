import { describe, it, expect } from 'vitest';
import philInsightsApi from './philInsights';

describe('philInsightsApi (stub)', () => {
  it('analyzeTrigger returns safe no-op response', async () => {
    const result = await philInsightsApi.analyzeTrigger();
    expect(result).toEqual({ data: null, error: null });
  });

  it('weeklyDigest returns safe no-op response', async () => {
    const result = await philInsightsApi.weeklyDigest();
    expect(result).toEqual({ data: null, error: null });
  });
});
