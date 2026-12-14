import { describe, expect, it } from 'vitest';
import { FOUNDATION_SAMPLE_METRICS } from './testOrgSampleMetricsFoundation';

describe('testOrgSampleMetricsFoundation', () => {
  it('populates all foundation room cards with verified citations and charts', () => {
    expect(Object.keys(FOUNDATION_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(20);
    for (const [key, metric] of Object.entries(FOUNDATION_SAMPLE_METRICS)) {
      expect(metric.isEmpty, key).toBe(false);
      expect(metric.chart, key).not.toBeNull();
      expect(metric.citation.citationToken.length, key).toBeGreaterThan(0);
    }
  });
});
