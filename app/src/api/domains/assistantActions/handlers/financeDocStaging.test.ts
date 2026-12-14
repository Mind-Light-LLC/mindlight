import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateWhere: vi.fn(),
  listFunds: vi.fn(),
  createFund: vi.fn(),
  recordFact: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    updateWhere: (...args: unknown[]) => mocks.updateWhere(...args),
  },
}));

vi.mock('../../financialsFunds', () => ({
  financialsFundsApi: {
    listFunds: (...args: unknown[]) => mocks.listFunds(...args),
    createFund: (...args: unknown[]) => mocks.createFund(...args),
  },
}));

vi.mock('../../orgAssertions', () => ({
  orgAssertionsApi: {
    recordFact: (...args: unknown[]) => mocks.recordFact(...args),
  },
}));

import { financeDocStagingHandlers } from './financeDocStaging';

describe('financeDocStagingHandlers.fund_upsert', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listFunds.mockResolvedValue({ data: [], error: null });
    mocks.createFund.mockImplementation(async (data: Record<string, unknown>) => ({
      data: { id: 'fund-new-1', ...data },
      error: null,
    }));
    mocks.updateWhere.mockImplementation(
      async (_table: string, where: { id: string }, patch: Record<string, unknown>) => ({
        data: [{ id: where.id, ...patch }],
        error: null,
      }),
    );
    mocks.recordFact.mockResolvedValue({ data: { id: 'assertion-1' }, error: null });
  });

  it('creates an unrestricted board-designated fund with strict DB CHECK coherence', async () => {
    const res = await financeDocStagingHandlers.fund_upsert(
      {
        name: 'Board Operating Reserve',
        net_asset_class: 'without_donor_restrictions',
        restriction_type: 'purpose', // ignored and coerced to null for unrestricted
        is_board_designated: true,
        balance: 85000,
      },
      'org-1',
    );

    expect(res.success).toBe(true);
    expect(mocks.createFund).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofit_id: 'org-1',
        name: 'Board Operating Reserve',
        net_asset_class: 'without_donor_restrictions',
        restriction_type: null,
        type: 'unrestricted',
        is_board_designated: true,
        balance: 85000,
      }),
    );
    expect(mocks.recordFact).not.toHaveBeenCalled();
  });

  it('defaults with_donor_restrictions to purpose + temporarily, and maps perpetual -> permanently', async () => {
    const defaultRes = await financeDocStagingHandlers.fund_upsert(
      {
        name: 'Youth Literacy Grant Fund',
        net_asset_class: 'with_donor_restrictions',
        is_board_designated: true, // forced false on donor-restricted funds
        balance: 40000,
      },
      'org-1',
    );
    expect(defaultRes.success).toBe(true);
    expect(mocks.createFund).toHaveBeenCalledWith(
      expect.objectContaining({
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'purpose',
        type: 'temporarily',
        is_board_designated: false,
      }),
    );

    const perpRes = await financeDocStagingHandlers.fund_upsert(
      {
        name: 'Founder Endowment',
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'perpetual',
        balance: 250000,
      },
      'org-1',
    );
    expect(perpRes.success).toBe(true);
    expect(mocks.createFund).toHaveBeenLastCalledWith(
      expect.objectContaining({
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'perpetual',
        type: 'permanently',
        is_board_designated: false,
      }),
    );
  });

  it('matches case-insensitively by (nonprofit_id, name) or fund_id and records provenance in org_assertions', async () => {
    mocks.listFunds.mockResolvedValue({
      data: [
        { id: 'Fund-ABC', nonprofit_id: 'org-1', name: 'Community Health Fund', balance: 10000 },
      ],
      error: null,
    });

    const byName = await financeDocStagingHandlers.fund_upsert(
      {
        name: '  community health fund ',
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'time_and_purpose',
        balance: 52500.5,
        workspace_file_id: 'file-audit-2025',
        evidence_quote: 'Community Health Fund ending restricted balance: $52,500.50',
        source_location: 'Note 6, p. 14',
      },
      'org-1',
    );

    expect(byName.success).toBe(true);
    expect(mocks.createFund).not.toHaveBeenCalled();
    expect(mocks.updateWhere).toHaveBeenCalledWith(
      'nonprofit_funds',
      { id: 'Fund-ABC', nonprofit_id: 'org-1' },
      expect.objectContaining({
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'time_and_purpose',
        type: 'temporarily',
        balance: 52500.5,
      }),
    );
    expect(mocks.recordFact).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        entityDomain: 'financials',
        fieldKey: 'fund_community_health_fund',
        valueScalar: '52500.5',
        sourceRecordId: 'file-audit-2025',
        supersessionReason: 'subsequent_filing',
      }),
    );

    const byId = await financeDocStagingHandlers.fund_upsert(
      {
        fund_id: 'fund-abc',
        name: 'Community Health Fund Renamed',
        net_asset_class: 'without_donor_restrictions',
      },
      'org-1',
    );
    expect(byId.success).toBe(true);
    expect(mocks.updateWhere).toHaveBeenLastCalledWith(
      'nonprofit_funds',
      { id: 'Fund-ABC', nonprofit_id: 'org-1' },
      expect.objectContaining({
        name: 'Community Health Fund Renamed',
        net_asset_class: 'without_donor_restrictions',
        restriction_type: null,
        type: 'unrestricted',
      }),
    );
  });

  it('rejects invalid net_asset_class, invalid restriction_type, or negative balance', async () => {
    const badClass = await financeDocStagingHandlers.fund_upsert(
      { name: 'Test', net_asset_class: 'temporarily_restricted' },
      'org-1',
    );
    expect(badClass.success).toBe(false);

    const badRestriction = await financeDocStagingHandlers.fund_upsert(
      {
        name: 'Test',
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'general',
      },
      'org-1',
    );
    expect(badRestriction.success).toBe(false);

    const negBal = await financeDocStagingHandlers.fund_upsert(
      { name: 'Test', net_asset_class: 'without_donor_restrictions', balance: -50 },
      'org-1',
    );
    expect(negBal.success).toBe(false);
  });
});

describe('financeDocStagingHandlers.org_financial_snapshot_stage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.recordFact.mockResolvedValue({
      data: { id: 'assertion-fy2025', field_key: 'financial_statement_fy2025' },
      error: null,
    });
  });

  it('writes financial_statement_fy<YYYY> to orgAssertionsApi.recordFact with structured snapshot and provenance', async () => {
    const res = await financeDocStagingHandlers.org_financial_snapshot_stage(
      {
        fiscal_year: 2025,
        as_of_date: '2025-12-31',
        source_kind: 'audited_financials',
        auditor_or_preparer: 'Hood & Strong LLP',
        total_revenue: 1850000,
        program_expenses: 1400000,
        management_general_expenses: 200000,
        fundraising_expenses: 100000,
        cash_and_equivalents: 420000,
        contracts_receivable_net: 95000,
        total_assets: 780000,
        total_liabilities: 130000,
        net_assets_without_restrictions: 450000,
        net_assets_with_restrictions: 200000,
        workspace_file_id: 'ws-file-99',
        evidence_quote: 'Total support and revenue $1,850,000; Net assets end of year $650,000.',
        source_location: 'Statements of Activities & Financial Position, pp. 3-4',
      },
      'org-apcc',
    );

    expect(res.success).toBe(true);
    expect(mocks.recordFact).toHaveBeenCalledWith({
      nonprofitId: 'org-apcc',
      entityDomain: 'financials',
      fieldKey: 'financial_statement_fy2025',
      valueScalar: '1850000',
      validFrom: '2025-12-31',
      sourceRecordId: 'ws-file-99',
      supersessionReason: 'subsequent_filing',
      valueStructured: expect.objectContaining({
        fiscal_year: 2025,
        as_of_date: '2025-12-31',
        source_kind: 'audited_financials',
        auditor_or_preparer: 'Hood & Strong LLP',
        total_revenue: 1850000,
        total_expenses: 1700000, // derived from functional sum when omitted
        total_net_assets: 650000, // derived from without + with restrictions when omitted
        cash_and_equivalents: 420000,
        evidence_quote: 'Total support and revenue $1,850,000; Net assets end of year $650,000.',
        source_location: 'Statements of Activities & Financial Position, pp. 3-4',
        workspace_file_id: 'ws-file-99',
      }),
    });
  });

  it('refuses snapshots missing evidence_quote, source_location, or valid ISO date', async () => {
    const noQuote = await financeDocStagingHandlers.org_financial_snapshot_stage(
      {
        fiscal_year: 2025,
        as_of_date: '2025-12-31',
        source_kind: 'form_990',
        total_revenue: 500000,
        source_location: 'Part I Line 12',
      },
      'org-apcc',
    );
    expect(noQuote.success).toBe(false);

    const badDate = await financeDocStagingHandlers.org_financial_snapshot_stage(
      {
        fiscal_year: 2025,
        as_of_date: '2025-02-30',
        source_kind: 'form_990',
        total_revenue: 500000,
        evidence_quote: 'Total revenue $500,000',
        source_location: 'Part I Line 12',
      },
      'org-apcc',
    );
    expect(badDate.success).toBe(false);
    expect(mocks.recordFact).not.toHaveBeenCalled();
  });
});
