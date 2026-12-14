import { describe, expect, it } from 'vitest';

import {
  toAllocationRows,
  toBoardMembers,
  toCompensatedEmails,
  toFilingInput,
  toFundRows,
  toGovernanceInput,
  toGrantRows,
} from './complianceInputs';

const AS_OF = new Date('2026-09-07T00:00:00Z');

describe('toFilingInput', () => {
  it('reads a valid fiscal year start month', () => {
    expect(toFilingInput({ fiscal_year_start_month: 7 }, null, AS_OF).fiscalYearStartMonth).toBe(7);
  });

  /**
   * Prod (2026-09-24): the column reads its default 1 on 630 of 630 real rows,
   * and the IRS accounting period disagrees on 134 of the 374 with a BMF row.
   */
  it('takes the fiscal year from the IRS record over the column default', () => {
    const input = toFilingInput({ fiscal_year_start_month: 1 }, null, AS_OF, {
      ACCT_PD: '09',
      FILING_REQ_CD: '01',
      PF_FILING_REQ_CD: '0',
    });
    expect(input.fiscalYearStartMonth).toBe(10);
    expect(input.fiscalYearSource).toEqual({ kind: 'irs-bmf', accountingPeriod: '09' });
  });

  it('labels the column as the source when there is no IRS record', () => {
    const input = toFilingInput({ fiscal_year_start_month: 1 }, null, AS_OF, null);
    expect(input.fiscalYearStartMonth).toBe(1);
    expect(input.fiscalYearSource).toEqual({ kind: 'organization-setting' });
    expect(input.irsFilingRequirement).toBeNull();
  });

  it('carries the IRS filing requirement code through', () => {
    const input = toFilingInput({ fiscal_year_start_month: 1 }, null, AS_OF, {
      ACCT_PD: '12',
      FILING_REQ_CD: '06',
      PF_FILING_REQ_CD: '0',
    });
    expect(input.irsFilingRequirement).toMatchObject({ code: '06', requiresReturn: false });
  });

  it('rejects a month outside 1-12 rather than deriving a wrong deadline', () => {
    expect(
      toFilingInput({ fiscal_year_start_month: 0 }, null, AS_OF).fiscalYearStartMonth,
    ).toBeNull();
    expect(
      toFilingInput({ fiscal_year_start_month: 13 }, null, AS_OF).fiscalYearStartMonth,
    ).toBeNull();
  });

  /**
   * annual_revenue and revenue hold enrichment estimates ABOUT the organization,
   * not figures from its books. Letting either decide which federal return
   * somebody owes is the unfounded verdict this engine exists to replace.
   */
  it('never takes receipts from the enrichment columns', () => {
    const input = toFilingInput({ annual_revenue: 750_000, revenue: 750_000 }, null, AS_OF);
    expect(input.grossReceipts).toBeNull();
    expect(input.totalAssets).toBeNull();
  });

  it('uses real totals when a caller supplies them', () => {
    const input = toFilingInput({}, { grossReceipts: 480_000, totalAssets: 90_000 }, AS_OF);
    expect(input.grossReceipts).toBe(480_000);
  });

  /** null says no source exists. [] would claim three years of missed returns. */
  it('passes filings as null, not as an empty history', () => {
    expect(toFilingInput({}, null, AS_OF).filings).toBeNull();
  });

  it('carries a published return url through', () => {
    expect(
      toFilingInput({ tax_form_990_url: 'https://x.org/990.pdf' }, null, AS_OF).publicReturnUrl,
    ).toBe('https://x.org/990.pdf');
    expect(toFilingInput({ tax_form_990_url: '' }, null, AS_OF).publicReturnUrl).toBeNull();
  });

  it('survives a null organization', () => {
    expect(toFilingInput(null, null, AS_OF).fiscalYearStartMonth).toBeNull();
  });
});

describe('toBoardMembers', () => {
  it('maps rows and keeps a missing is_active distinct from false', () => {
    const rows = toBoardMembers([
      { id: 'b1', name: 'Ana', role: 'Chair' },
      { name: 'Ben', is_active: false },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows?.[0]).toMatchObject({ id: 'b1', name: 'Ana', role: 'Chair', is_active: null });
    expect(rows?.[1].is_active).toBe(false);
  });

  it('reads an absent source as null, not an empty board', () => {
    expect(toBoardMembers(null)).toBeNull();
    expect(toBoardMembers([])).toEqual([]);
  });
});

describe('toCompensatedEmails', () => {
  it('collects the emails of people with a salary recorded', () => {
    expect(
      toCompensatedEmails([
        { invite_email: 'ana@x.org', salary: 62_000 },
        { invite_email: 'ben@x.org', salary: 0 },
      ]),
    ).toEqual(['ana@x.org']);
  });

  /**
   * The branch that matters. An empty list would say we checked payroll and no
   * director is on it, and every organization that has not entered salaries
   * would be reported as having a fully independent board.
   */
  it('returns null when nobody on the roster has a salary recorded', () => {
    expect(
      toCompensatedEmails([{ invite_email: 'ana@x.org' }, { invite_email: 'ben@x.org' }]),
    ).toBeNull();
  });

  it('drops a paid row with no email so a blank cannot match a blank', () => {
    expect(
      toCompensatedEmails([{ salary: 50_000 }, { invite_email: 'ana@x.org', salary: 1 }]),
    ).toEqual(['ana@x.org']);
  });

  it('reads an absent roster as null', () => {
    expect(toCompensatedEmails(null)).toBeNull();
  });
});

describe('toGovernanceInput', () => {
  it('passes attestations as null, because nobody has been asked yet', () => {
    expect(toGovernanceInput([], [], AS_OF).attestations).toBeNull();
  });
});

describe('toFundRows', () => {
  it('maps a fund and treats a missing board designation as false', () => {
    const rows = toFundRows([{ id: 'f1', name: 'Reserve', balance: 1000 }]);
    expect(rows?.[0]).toMatchObject({
      id: 'f1',
      name: 'Reserve',
      balance: 1000,
      is_board_designated: false,
    });
  });

  it('parses a numeric string balance, since postgres numerics arrive as strings', () => {
    expect(toFundRows([{ name: 'F', balance: '2500.50' }])?.[0].balance).toBe(2500.5);
  });

  it('defaults an unreadable balance to zero rather than NaN', () => {
    expect(toFundRows([{ name: 'F', balance: 'not a number' }])?.[0].balance).toBe(0);
  });
});

describe('toGrantRows', () => {
  it('falls back from grant_name to title', () => {
    expect(toGrantRows([{ funder_name: 'Hale', title: 'Youth 2026' }])?.[0].grant_name).toBe(
      'Youth 2026',
    );
  });

  it('reads an empty allowed-category array as null so no rule is invented', () => {
    expect(
      toGrantRows([{ funder_name: 'H', allowed_cost_categories: [] }])?.[0].allowed_cost_categories,
    ).toBeNull();
  });
});

describe('toAllocationRows', () => {
  it('defaults an unknown status to proposed, which is never judged', () => {
    expect(toAllocationRows([{ grant_id: 'g1' }])?.[0].status).toBe('proposed');
  });

  /** hasEvidence in the engine owns what counts; deciding it twice is a bug. */
  it('passes evidence through untouched', () => {
    const evidence = [{ receipt: 'r1' }];
    expect(toAllocationRows([{ grant_id: 'g1', evidence }])?.[0].evidence).toBe(evidence);
    expect(toAllocationRows([{ grant_id: 'g1' }])?.[0].evidence).toBeUndefined();
  });
});
