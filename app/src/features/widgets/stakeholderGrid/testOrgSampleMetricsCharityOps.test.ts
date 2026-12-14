import { describe, expect, it } from 'vitest';
import { CHARITY_OPS_SAMPLE_METRICS } from './testOrgSampleMetricsCharityOps';

describe('testOrgSampleMetricsCharityOps', () => {
  it('provides non-empty cited sample metrics for Charities Programs, Events, Compliance, and Team cards', () => {
    expect(Object.keys(CHARITY_OPS_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(12);
    for (const metric of Object.values(CHARITY_OPS_SAMPLE_METRICS)) {
      expect(metric.isEmpty).toBe(false);
      expect(metric.chart).not.toBeNull();
    }
  });
});
