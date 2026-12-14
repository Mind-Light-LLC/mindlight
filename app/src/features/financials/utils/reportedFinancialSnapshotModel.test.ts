import { describe, expect, it } from 'vitest';
import type { OrgAssertionRow } from '@api';
import {
  extractReportedFinancialSnapshots,
  formatSnapshotAsOfDate,
} from './reportedFinancialSnapshotModel';

function makeRow(overrides: Partial<OrgAssertionRow> = {}): OrgAssertionRow {
  return {
    id: 'row-1',
    nonprofit_id: 'org-1',
    entity_domain: 'financials',
    field_key: 'financial_statement_fy2025',
    value_scalar: '900000',
    value_structured: {
      fiscal_year: 2025,
      as_of_date: '2025-06-30',
      source_kind: 'audited_financials',
      auditor_or_preparer: 'BPM LLP',
      total_revenue: 900000,
      total_expenses: 850000,
      program_expenses: 680000,
      management_general_expenses: 102000,
      fundraising_expenses: 68000,
      cash_and_equivalents: 210000,
      contracts_receivable_net: 45000,
      total_assets: 500000,
      total_liabilities: 80000,
      net_assets_without_restrictions: 300000,
      net_assets_with_restrictions: 120000,
      evidence_quote: 'Total support and revenue $900,000.',
      source_location: 'Statement of Activities, p. 4',
      workspace_file_id: 'ws-1',
    },
    valid_from: '2025-06-30T00:00:00.000Z',
    valid_to: null,
    recorded_at: '2026-01-15T00:00:00.000Z',
    source_system: 'mindlight',
    source_record_id: 'ws-1',
    provided_or_inferred: 'provided',
    verification_level: 'L1',
    superseded_by: null,
    supersession_reason: null,
    ...overrides,
  };
}

describe('reportedFinancialSnapshotModel', () => {
  it('formats ISO dates and preserves non-ISO labels gracefully', () => {
    expect(formatSnapshotAsOfDate('2025-12-31')).toBe('Dec 31, 2025');
    expect(formatSnapshotAsOfDate('2025-06-30T00:00:00.000Z')).toBe('Jun 30, 2025');
    expect(formatSnapshotAsOfDate('2025-13-01')).toBe('2025-13-01');
    expect(formatSnapshotAsOfDate('FY25 End')).toBe('FY25 End');
    expect(formatSnapshotAsOfDate('   ')).toBe('Date unrecorded');
  });

  it('derives totalNetAssets, functional expense percentages, and deduplicates same-year rows by recorded_at', () => {
    const older2025 = makeRow({
      id: 'older',
      recorded_at: '2026-01-01T00:00:00.000Z',
      value_structured: { fiscal_year: 2025, total_revenue: 800000 },
    });
    const newer2025 = makeRow({
      id: 'newer',
      recorded_at: '2026-02-01T00:00:00.000Z',
    });
    const budget2026 = makeRow({
      id: 'budget-2026',
      field_key: 'financial_statement_fy2026',
      value_scalar: '1100000',
      value_structured: {
        source_kind: 'board_budget',
        total_expenses: 1000000,
        program_expenses: 0,
        management_general_expenses: 0,
        fundraising_expenses: 0,
      },
      valid_from: '2026-12-31',
      recorded_at: '2026-03-01T00:00:00.000Z',
    });
    const ignoredIdentity = makeRow({
      id: 'identity-row',
      entity_domain: 'identity',
    });
    const ignoredKey = makeRow({
      id: 'other-key',
      field_key: 'fund_operating',
    });

    const out = extractReportedFinancialSnapshots([
      older2025,
      newer2025,
      budget2026,
      ignoredIdentity,
      ignoredKey,
    ]);

    expect(out.map((s) => s.assertionId)).toEqual(['budget-2026', 'newer']);
    expect(out[0]?.sourceKindLabel).toBe('Board-Approved Budget');
    expect(out[0]?.totalRevenue).toBe(1100000);
    expect(out[0]?.functionalSplit?.basisTotal).toBe(1000000);
    expect(out[1]?.totalNetAssets).toBe(420000);
    expect(out[1]?.functionalSplit).toEqual({
      programAmount: 680000,
      managementGeneralAmount: 102000,
      fundraisingAmount: 68000,
      basisTotal: 850000,
      programPct: 80,
      managementGeneralPct: 12,
      fundraisingPct: 8,
    });
  });
});
