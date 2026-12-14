import { describe, expect, it } from 'vitest';
import { CORPORATE_SAMPLE_METRICS } from './testOrgSampleMetricsCorporate';

describe('testOrgSampleMetricsCorporate', () => {
  it('populates all corporate CSR room cards with verified citations and charts', () => {
    expect(Object.keys(CORPORATE_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(20);
    for (const [key, metric] of Object.entries(CORPORATE_SAMPLE_METRICS)) {
      expect(metric.isEmpty, key).toBe(false);
      expect(metric.chart, key).not.toBeNull();
      expect(metric.citation.citationToken.length, key).toBeGreaterThan(0);
    }
  });
});
