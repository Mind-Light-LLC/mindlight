import { describe, expect, it } from 'vitest';
import { GOVERNANCE_SAMPLE_METRICS, buildSampleMetric } from './testOrgSampleMetricsGovernance';
import { OVERSIGHT_SAMPLE_METRICS } from './testOrgSampleMetricsOversight';
import { PARTNER_SAMPLE_METRICS } from './testOrgSampleMetricsPartners';

describe('testOrgSampleMetricsGovernance', () => {
  it('builds non-empty citation-grounded metrics across governance, oversight, and partner cards', () => {
    const custom = buildSampleMetric({
      headlineValue: '$10,000',
      headlineUnit: 'verified',
      subline: 'Reconciled sample metric',
      provenanceBadge: 'Verified ledger',
      chart: { kind: 'sparkline', ariaLabel: 'Trend', points: [1, 2, 3] },
      citationToken: 'tok:1',
      tableName: 'financial_accounts',
      fields: [{ label: 'Account', value: 'Operating' }],
    });
    expect(custom.isEmpty).toBe(false);
    expect(Object.keys(GOVERNANCE_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(11);
    expect(Object.keys(OVERSIGHT_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(11);
    expect(Object.keys(PARTNER_SAMPLE_METRICS).length).toBeGreaterThanOrEqual(14);
  });
});
