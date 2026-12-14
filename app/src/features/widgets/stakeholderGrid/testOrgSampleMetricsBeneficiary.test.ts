import { describe, expect, it } from 'vitest';
import { BENEFICIARY_SAMPLE_METRICS } from './testOrgSampleMetricsBeneficiary';

describe('testOrgSampleMetricsBeneficiary', () => {
  it('populates all beneficiary room cards with verified citations and charts', () => {
    expect(Object.keys(BENEFICIARY_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(16);
    for (const [key, metric] of Object.entries(BENEFICIARY_SAMPLE_METRICS)) {
      expect(metric.isEmpty, key).toBe(false);
      expect(metric.chart, key).not.toBeNull();
      expect(metric.citation.citationToken.length, key).toBeGreaterThan(0);
    }
  });
});
