import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { OrgAssertionRow } from '@api';
import ReportedFinancialSnapshotCard from './ReportedFinancialSnapshotCard';
import { extractReportedFinancialSnapshots } from '../utils/reportedFinancialSnapshotModel';

afterEach(cleanup);

function makeAssertion(overrides: Partial<OrgAssertionRow> = {}): OrgAssertionRow {
  return {
    id: 'a-2025',
    nonprofit_id: 'org-apcc',
    entity_domain: 'financials',
    field_key: 'financial_statement_fy2025',
    value_scalar: '1850000',
    value_structured: {
      fiscal_year: 2025,
      as_of_date: '2025-12-31',
      source_kind: 'audited_financials',
      auditor_or_preparer: 'Hood & Strong LLP',
      total_revenue: 1850000,
      total_expenses: 1600000,
      program_expenses: 1280000,
      management_general_expenses: 208000,
      fundraising_expenses: 112000,
      cash_and_equivalents: 410000,
      contracts_receivable_net: 95000,
      total_assets: 790000,
      total_liabilities: 140000,
      net_assets_without_restrictions: 450000,
      net_assets_with_restrictions: 200000,
      total_net_assets: 650000,
      evidence_quote:
        'Total revenue and support was $1,850,000 and ending net assets totaled $650,000.',
      source_location: 'Statements of Activities & Position, pp. 3-4',
      workspace_file_id: 'file-audit-25',
    },
    valid_from: '2025-12-31T00:00:00.000Z',
    valid_to: null,
    recorded_at: '2026-04-10T12:00:00.000Z',
    source_system: 'mindlight',
    source_record_id: 'file-audit-25',
    provided_or_inferred: 'provided',
    verification_level: 'L1',
    superseded_by: null,
    supersession_reason: null,
    ...overrides,
  };
}

describe('ReportedFinancialSnapshotCard and model', () => {
  it('ignores superseded or non-financial assertions and sorts live snapshots newest FY first', () => {
    const snapshots = extractReportedFinancialSnapshots([
      makeAssertion({
        id: 'a-superseded',
        valid_to: '2026-04-10T12:00:00.000Z',
        superseded_by: 'a-2025',
      }),
      makeAssertion({
        id: 'a-2024',
        field_key: 'financial_statement_fy2024',
        value_scalar: '1500000',
        value_structured: {
          fiscal_year: 2024,
          as_of_date: '2024-12-31',
          source_kind: 'form_990',
          total_revenue: 1500000,
          evidence_quote: 'Form 990 Part I Line 12 total revenue $1,500,000.',
          source_location: 'Form 990 Part I, p. 1',
        },
      }),
      makeAssertion(),
    ]);

    expect(snapshots.map((s) => s.fiscalYear)).toEqual([2025, 2024]);
    expect(snapshots[0]?.headerBadge).toBe('As of Dec 31, 2025 · Audited Financials');
    expect(snapshots[0]?.functionalSplit).toMatchObject({
      programPct: 80,
      managementGeneralPct: 13,
      fundraisingPct: 7,
    });
  });

  it('renders headline figures, functional expense split %, and interactive provenance popover', () => {
    const snapshots = extractReportedFinancialSnapshots([
      makeAssertion(),
      makeAssertion({
        id: 'a-2024',
        field_key: 'financial_statement_fy2024',
        value_structured: {
          fiscal_year: 2024,
          as_of_date: '2024-12-31',
          source_kind: 'form_990',
          total_revenue: 1490000,
          evidence_quote: 'Prior year Form 990 total revenue $1,490,000.',
          source_location: 'Form 990 Part I, p. 1',
        },
      }),
    ]);

    render(<ReportedFinancialSnapshotCard snapshots={snapshots} />);

    expect(screen.getByText('As of Dec 31, 2025 · Audited Financials')).toBeInTheDocument();
    expect(screen.getByText('$1,850,000')).toBeInTheDocument();
    expect(screen.getByText('$410,000')).toBeInTheDocument();
    expect(screen.getByText('$1,600,000')).toBeInTheDocument();
    expect(screen.getByText('$650,000')).toBeInTheDocument();
    expect(screen.getByText(/80% Program Services/)).toBeInTheDocument();
    expect(screen.getByText(/M&G:/)).toBeInTheDocument();
    expect(screen.getByText(/Fundraising:/)).toBeInTheDocument();

    const provBtn = screen.getByRole('button', {
      name: /Provenance · Statements of Activities & Position, pp\. 3-4/,
    });
    expect(provBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(provBtn);
    expect(provBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Statement provenance citation' })).toHaveTextContent(
      'Total revenue and support was $1,850,000 and ending net assets totaled $650,000.',
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('region', { name: 'Statement provenance citation' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'FY2024' }));
    expect(screen.getByText('As of Dec 31, 2024 · IRS Form 990')).toBeInTheDocument();
    expect(screen.getByText('$1,490,000')).toBeInTheDocument();
  });
});
