import { describe, expect, it } from 'vitest';
import { PARTNER_SAMPLE_METRICS } from './testOrgSampleMetricsPartners';

describe('testOrgSampleMetricsPartners', () => {
  it('provides populated Corporate, Donor/Volunteer, and Beneficiary card metrics', () => {
    for (const [key, metric] of Object.entries(PARTNER_SAMPLE_METRICS)) {
      expect(metric.isEmpty, key).toBe(false);
      expect(metric.citation.citationToken.length).toBeGreaterThan(0);
    }
  });
});
