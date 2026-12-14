import { describe, expect, it } from 'vitest';
import { OVERSIGHT_SAMPLE_METRICS } from './testOrgSampleMetricsOversight';

describe('testOrgSampleMetricsOversight', () => {
  it('provides populated Board and Foundation card metrics with verified citations', () => {
    for (const [key, metric] of Object.entries(OVERSIGHT_SAMPLE_METRICS)) {
      expect(metric.isEmpty, key).toBe(false);
      expect(metric.citation.citationToken.length).toBeGreaterThan(0);
    }
  });
});
