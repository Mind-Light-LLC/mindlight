import { describe, expect, it } from 'vitest';
import {
  CORPORATE_NUMERIC_STYLE,
  CORPORATE_TABULAR_NUMS_CLASS,
  buildLiveCard,
  buildUnmeasuredCard,
  nteePillarLabel,
  pct,
  usd,
  usdCompact,
} from './corporateCsrLiveProjectionHelpers';

describe('corporateCsrLiveProjectionHelpers', () => {
  it('formats currency, compact currency, percentages, and NTEE pillars cleanly', () => {
    expect(usd(125000)).toBe('$1,250');
    expect(usdCompact(8450000)).toBe('$84.5K');
    expect(usdCompact(50000)).toBe('$500');
    expect(pct(3, 4)).toBe('75.0%');
    expect(pct(1, 0)).toBe('0.0%');
    expect(nteePillarLabel('K31')).toBe('Food Security');
    expect(nteePillarLabel('B20')).toBe('Youth Literacy');
    expect(nteePillarLabel(null)).toBe('Community Impact');
    expect(CORPORATE_TABULAR_NUMS_CLASS).toBe('tabular-nums');
    expect(CORPORATE_NUMERIC_STYLE.fontVariantNumeric).toBe('tabular-nums');
  });

  it('builds live and unmeasured card structures with human-readable provenance', () => {
    const unmeasured = buildUnmeasuredCard({
      cardKey: 'corp-budget-pulse',
      ledgerLabel: 'Corporate CSR Policy Ledger',
      provenanceBadge: 'Verified ledger',
      syncedAtIso: '2026-12-07T00:00:00Z',
      metricLabel: 'Annual CSR pool',
    });
    expect(unmeasured.isEmpty).toBe(true);
    expect(unmeasured.headlineValue).toBe('Not recorded');
    expect(unmeasured.citation.tableName).toBe('Corporate CSR Policy Ledger');

    const live = buildLiveCard({
      headlineValue: '$50,000',
      headlineUnit: 'remaining',
      subline: 'Available CSR pool',
      provenanceBadge: 'Verified ledger',
      chart: null,
      citationToken: 'csr-budget:fy2026',
      ledgerLabel: 'Corporate CSR Policy Ledger',
      syncedAtIso: '2026-12-07T00:00:00Z',
      fields: [{ label: 'Pool', value: '$50,000' }],
    });
    expect(live.isEmpty).toBe(false);
    expect(live.headlineValue).toBe('$50,000');
  });
});
