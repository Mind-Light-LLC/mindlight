import { describe, expect, it } from 'vitest';

import {
  evaluateFiling,
  lastClosedFiscalPeriod,
  requiredForm,
  type FilingInput,
} from './filing.ts';
import { irsFilingRequirement } from './irsRecord.ts';

const AS_OF = new Date('2026-09-07T00:00:00Z');

const base: FilingInput = {
  fiscalYearStartMonth: 1,
  grossReceipts: 480_000,
  totalAssets: 320_000,
  filings: null,
  publicReturnUrl: null,
  asOf: AS_OF,
};

const byId = (input: FilingInput, id: string) => {
  const found = evaluateFiling(input).find((o) => o.id === id);
  if (!found) throw new Error(`no obligation ${id}`);
  return found;
};

describe('lastClosedFiscalPeriod', () => {
  it('closes a calendar year on December 31 and comes due the following May 15', () => {
    const p = lastClosedFiscalPeriod(1, AS_OF);
    expect(p.periodEnd.toISOString().slice(0, 10)).toBe('2025-12-31');
    expect(p.dueAt.toISOString().slice(0, 10)).toBe('2026-05-15');
    expect(p.fiscalYear).toBe(2025);
  });

  it('closes a June 30 year end and comes due that November 15', () => {
    const p = lastClosedFiscalPeriod(7, AS_OF);
    expect(p.periodEnd.toISOString().slice(0, 10)).toBe('2026-06-30');
    expect(p.dueAt.toISOString().slice(0, 10)).toBe('2026-11-15');
  });

  /**
   * The regression this function was written wrong for the first time. Read in
   * May, a June 30 year end has NOT closed the period that began last July, so
   * the answer is the one before it. A seed of `year - 1` with a forward-only
   * walk returns a period still in progress and invents a due date for it.
   */
  it('does not return a period that has not closed yet', () => {
    const p = lastClosedFiscalPeriod(7, new Date('2026-05-20T00:00:00Z'));
    expect(p.periodEnd.toISOString().slice(0, 10)).toBe('2025-06-30');
    expect(p.dueAt.toISOString().slice(0, 10)).toBe('2025-11-15');
    expect(p.periodEnd.getTime()).toBeLessThan(new Date('2026-05-20T00:00:00Z').getTime());
  });

  it('handles the days right after a period closes', () => {
    const p = lastClosedFiscalPeriod(1, new Date('2026-01-05T00:00:00Z'));
    expect(p.periodEnd.toISOString().slice(0, 10)).toBe('2025-12-31');
  });
});

describe('requiredForm', () => {
  it('puts an organization at or under the 990-N ceiling on the e-Postcard', () => {
    expect(requiredForm(50_000, 10_000)).toBe('990-N');
    expect(requiredForm(0, 0)).toBe('990-N');
  });

  it('puts an organization under both EZ ceilings on the 990-EZ', () => {
    expect(requiredForm(199_999, 499_999)).toBe('990-EZ');
  });

  it('sends an organization over either EZ ceiling to the full 990', () => {
    expect(requiredForm(200_000, 100_000)).toBe('990');
    expect(requiredForm(120_000, 500_000)).toBe('990');
  });

  /** Unknown assets must not buy a smaller form by default. */
  it('assumes assets are over the ceiling when they are unknown', () => {
    expect(requiredForm(120_000, null)).toBe('990');
  });

  it('returns null rather than guessing when receipts are unknown', () => {
    expect(requiredForm(null, 10_000)).toBeNull();
  });
});

describe('evaluateFiling', () => {
  it('reads a missing filing SOURCE as unknown, never as a miss', () => {
    const o = byId({ ...base, filings: null }, 'filing.annual-return');
    expect(o.status).toBe('unknown');
    expect(o.severity).toBeNull();
    expect(o.dueAt).toBe('2026-05-15');
  });

  it('reads an empty filing history past the deadline as unmet', () => {
    const o = byId({ ...base, filings: [] }, 'filing.annual-return');
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('high');
    expect(o.finding).toContain('May 15, 2026');
  });

  /**
   * Read against live data the headline came out as "your annual return for the
   * year ended...", because the fallback name is a noun phrase and every branch
   * opens its sentence with it.
   */
  it('opens the finding with a capital letter when the form is unknown', () => {
    for (const filings of [null, []]) {
      const o = byId({ ...base, grossReceipts: null, filings }, 'filing.annual-return');
      expect(o.finding.startsWith('Your annual return'), o.finding).toBe(true);
    }
  });

  it('names the form when receipts are known', () => {
    const o = byId({ ...base, filings: [] }, 'filing.annual-return');
    expect(o.finding.startsWith('Form 990')).toBe(true);
  });

  it('reads a recorded filing for the closed year as met', () => {
    const o = byId(
      { ...base, filings: [{ fiscalYear: 2025, form: '990', filedAt: '2026-04-02T00:00:00Z' }] },
      'filing.annual-return',
    );
    expect(o.status).toBe('met');
    expect(o.evidence.some((e) => e.label === 'Filed')).toBe(true);
  });

  it('warns inside the deadline window and stays quiet outside it', () => {
    const inWindow = byId(
      { ...base, filings: [], asOf: new Date('2026-04-01T00:00:00Z') },
      'filing.annual-return',
    );
    expect(inWindow.status).toBe('at_risk');

    const outside = byId(
      { ...base, filings: [], asOf: new Date('2026-01-10T00:00:00Z') },
      'filing.annual-return',
    );
    expect(outside.status).toBe('met');
  });

  it('calls three consecutive missed years critical and unmet', () => {
    const o = byId({ ...base, filings: [] }, 'filing.auto-revocation');
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('critical');
  });

  it('calls two consecutive missed years critical but still at risk', () => {
    const o = byId(
      { ...base, filings: [{ fiscalYear: 2023, form: '990', filedAt: '2024-05-01T00:00:00Z' }] },
      'filing.auto-revocation',
    );
    expect(o.status).toBe('at_risk');
    expect(o.severity).toBe('critical');
  });

  it('does not claim revocation risk with no filing history to read', () => {
    const o = byId({ ...base, filings: null }, 'filing.auto-revocation');
    expect(o.status).toBe('unknown');
  });

  it('never marks unpublished returns as a failure, because the law allows copies on request', () => {
    expect(byId(base, 'filing.public-inspection').status).toBe('unknown');
    expect(
      byId({ ...base, publicReturnUrl: 'https://example.org/990.pdf' }, 'filing.public-inspection')
        .status,
    ).toBe('met');
  });

  /** Every status other than met/not_applicable owes the reader a next step. */
  it('gives every obligation that is not met a remedy', () => {
    for (const o of evaluateFiling({ ...base, filings: [] })) {
      if (o.status === 'met' || o.status === 'not_applicable') continue;
      expect(o.remedy, `${o.id} has no remedy`).not.toBeNull();
    }
  });
});

describe('requiredForm reads the rule in force when the tax year began', () => {
  const begins = (iso: string) => ({ periodStart: new Date(`${iso}T00:00:00Z`) });

  it('the 990-N ceiling was $25,000 through 2009 and $50,000 from 2010', () => {
    expect(requiredForm(40_000, 10_000, begins('2009-01-01'))).toBe('990-EZ');
    expect(requiredForm(40_000, 10_000, begins('2009-07-01'))).toBe('990-EZ');
    expect(requiredForm(40_000, 10_000, begins('2010-01-01'))).toBe('990-N');
  });

  it('the 990-EZ floor stepped down through the 2008 to 2010 phase-in', () => {
    expect(requiredForm(900_000, 2_000_000, begins('2008-07-01'))).toBe('990-EZ');
    expect(requiredForm(900_000, 2_000_000, begins('2009-01-01'))).toBe('990');
    expect(requiredForm(150_000, 400_000, begins('2010-07-01'))).toBe('990-EZ');
  });

  it('the permanent floor is inclusive and the phase-in floors were not', () => {
    expect(requiredForm(200_000, 100_000, begins('2011-01-01'))).toBe('990');
    expect(requiredForm(1_000_000, 100_000, begins('2008-01-01'))).toBe('990-EZ');
  });

  it("a period before the earliest window is unknown, never today's rule", () => {
    expect(requiredForm(40_000, 10_000, begins('2005-01-01'))).toBeNull();
  });
});

/**
 * CMP-1 and CMP-3 (2026-09-24): the IRS record decides whether a return is owed
 * and the evidence names where the fiscal year came from. Prod has 7 churches
 * (code 06), 2 religious orgs (13) and 1 code 00 among real organizations.
 */
describe('evaluateFiling over the IRS record', () => {
  const code = (filingReqCd: string, pfFilingReqCd = '0') =>
    irsFilingRequirement({ acctPd: '12', filingReqCd, pfFilingReqCd });

  it.each(['06', '13', '00'])('owes no annual return under code %s', (c) => {
    const input = { ...base, irsFilingRequirement: code(c) };
    const annual = byId(input, 'filing.annual-return');
    expect(annual.status).toBe('not_applicable');
    expect(annual.dueAt).toBeNull();
    expect(annual.authority.citation).toContain(`filing requirement code ${c}`);
    expect(annual.evidence[0].value.startsWith(`${c}: `)).toBe(true);
    expect(byId(input, 'filing.auto-revocation').status).toBe('not_applicable');
  });

  it('keeps a private foundation coded 00 on the hook for a return', () => {
    const input = { ...base, irsFilingRequirement: code('00', '1') };
    expect(byId(input, 'filing.annual-return').status).toBe('unknown');
    expect(byId(input, 'filing.annual-return').dueAt).toBe('2026-05-15');
  });

  it('leaves a group return unknown even with a filing history, and says why', () => {
    const input = { ...base, filings: [], irsFilingRequirement: code('03') };
    const annual = byId(input, 'filing.annual-return');
    expect(annual.status).toBe('unknown');
    expect(annual.finding).toContain('group return');
  });

  it('names the e-Postcard for code 02 when receipts are unknown', () => {
    const input = { ...base, grossReceipts: null, irsFilingRequirement: code('02') };
    expect(byId(input, 'filing.annual-return').finding).toContain('Form 990-N');
  });

  it('says the fiscal year end came from the IRS record', () => {
    const input: FilingInput = {
      ...base,
      fiscalYearStartMonth: 10,
      fiscalYearSource: { kind: 'irs-bmf', accountingPeriod: '09' },
    };
    const annual = byId(input, 'filing.annual-return');
    expect(annual.dueAt).toBe('2026-02-15');
    expect(annual.evidence[0]).toMatchObject({
      label: 'Fiscal year ended',
      source: 'verification',
    });
    expect(annual.evidence[1]).toEqual({
      label: 'Fiscal year end from',
      value: 'IRS record, accounting period 09',
      source: 'verification',
    });
  });

  it('says when the fiscal year end rests only on the workspace setting', () => {
    const input: FilingInput = { ...base, fiscalYearSource: { kind: 'organization-setting' } };
    const from = byId(input, 'filing.annual-return').evidence.find(
      (e) => e.label === 'Fiscal year end from',
    );
    expect(from).toMatchObject({ source: 'settings' });
    expect(from?.value).toContain('not confirmed by an IRS record');
  });
});
