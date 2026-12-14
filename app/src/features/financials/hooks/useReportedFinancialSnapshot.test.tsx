import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listOrgRecordFacts: vi.fn(),
}));

vi.mock('@api/domains/orgAssertions', () => ({
  orgAssertionsApi: {
    listOrgRecordFacts: (...args: unknown[]) => mocks.listOrgRecordFacts(...args),
  },
}));

import { useReportedFinancialSnapshot } from './useReportedFinancialSnapshot';

describe('useReportedFinancialSnapshot', () => {
  beforeEach(() => {
    mocks.listOrgRecordFacts.mockReset();
  });

  it('stays idle without fetching when disabled or nonprofitId is missing', () => {
    const { result } = renderHook(() => useReportedFinancialSnapshot('org-1', false));
    expect(result.current.loading).toBe(false);
    expect(result.current.snapshots).toEqual([]);
    expect(result.current.latest).toBeNull();
    expect(mocks.listOrgRecordFacts).not.toHaveBeenCalled();
  });

  it('loads financial_statement_fy* snapshots, surfaces errors honestly, and reloads on demand', async () => {
    mocks.listOrgRecordFacts
      .mockResolvedValueOnce({
        data: null,
        error: new Error('Temporary read error'),
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'snap-1',
            nonprofit_id: 'org-apcc',
            entity_domain: 'financials',
            field_key: 'financial_statement_fy2025',
            value_scalar: '1250000',
            value_structured: {
              fiscal_year: 2025,
              as_of_date: '2025-12-31',
              source_kind: 'audited_financials',
              total_revenue: 1250000,
              evidence_quote: 'Revenue $1,250,000',
              source_location: 'p. 3',
            },
            valid_from: '2025-12-31T00:00:00.000Z',
            valid_to: null,
            recorded_at: '2026-04-01T00:00:00.000Z',
            source_system: 'mindlight',
            provided_or_inferred: 'provided',
            verification_level: 'L1',
            superseded_by: null,
            supersession_reason: null,
          },
        ],
        error: null,
      });

    const { result } = renderHook(() => useReportedFinancialSnapshot('org-apcc', true));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Temporary read error');
    expect(result.current.latest).toBeNull();

    act(() => {
      result.current.reload();
    });

    await waitFor(() => expect(result.current.latest?.fiscalYear).toBe(2025));
    expect(result.current.error).toBeNull();
    expect(result.current.latest?.totalRevenue).toBe(1250000);
  });
});
