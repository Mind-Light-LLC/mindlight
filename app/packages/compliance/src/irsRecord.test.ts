import { describe, expect, it } from 'vitest';

import {
  accountingPeriodEndMonth,
  bmfFactsFromPayload,
  irsFilingRequirement,
  resolveFiscalYear,
  type IrsBmfFacts,
} from './irsRecord.ts';

const facts = (over: Partial<IrsBmfFacts> = {}): IrsBmfFacts => ({
  acctPd: '12',
  filingReqCd: '01',
  pfFilingReqCd: '0',
  ...over,
});

describe('bmfFactsFromPayload', () => {
  it('reads the three fields as the IRS extract names them', () => {
    expect(
      bmfFactsFromPayload({ ACCT_PD: '09', FILING_REQ_CD: '06', PF_FILING_REQ_CD: '0', NAME: 'X' }),
    ).toEqual({ acctPd: '09', filingReqCd: '06', pfFilingReqCd: '0' });
  });

  it('keeps a missing or blank field null and refuses a non-object payload', () => {
    expect(bmfFactsFromPayload({ ACCT_PD: '  ' })).toEqual({
      acctPd: null,
      filingReqCd: null,
      pfFilingReqCd: null,
    });
    expect(bmfFactsFromPayload(null)).toBeNull();
    expect(bmfFactsFromPayload(['09'])).toBeNull();
    expect(bmfFactsFromPayload('09')).toBeNull();
  });
});

describe('accountingPeriodEndMonth', () => {
  it('parses 01 to 12 and nothing else', () => {
    expect(accountingPeriodEndMonth('09')).toBe(9);
    expect(accountingPeriodEndMonth('12')).toBe(12);
    expect(accountingPeriodEndMonth('00')).toBeNull();
    expect(accountingPeriodEndMonth('13')).toBeNull();
    expect(accountingPeriodEndMonth('Sep')).toBeNull();
    expect(accountingPeriodEndMonth(null)).toBeNull();
  });
});

describe('resolveFiscalYear', () => {
  /** Prod: the column reads its default 1 on 630 of 630 rows; ACCT_PD disagrees on 134. */
  it('prefers the IRS accounting period over the column default', () => {
    expect(resolveFiscalYear(facts({ acctPd: '09' }), 1)).toEqual({
      startMonth: 10,
      source: { kind: 'irs-bmf', accountingPeriod: '09' },
    });
  });

  it('turns a December year end into a January start, and June into July', () => {
    expect(resolveFiscalYear(facts({ acctPd: '12' }), null).startMonth).toBe(1);
    expect(resolveFiscalYear(facts({ acctPd: '06' }), null).startMonth).toBe(7);
  });

  it('falls back to the workspace setting and says that is the source', () => {
    expect(resolveFiscalYear(null, 1)).toEqual({
      startMonth: 1,
      source: { kind: 'organization-setting' },
    });
    expect(resolveFiscalYear(facts({ acctPd: null }), 7).source).toEqual({
      kind: 'organization-setting',
    });
  });

  it('is unknown when neither source has a month', () => {
    expect(resolveFiscalYear(null, null)).toEqual({ startMonth: null, source: null });
  });
});

describe('irsFilingRequirement', () => {
  it.each([
    ['06', 'Not required to file (church)'],
    ['13', 'Not required to file (religious organization)'],
    ['00', 'Not required to file (all other)'],
    ['07', 'Government 501(c)(1)'],
    ['14', 'Not required to file (instrumentalities of states or political subdivisions)'],
  ])('reads code %s as no annual return required', (code, legend) => {
    const req = irsFilingRequirement(facts({ filingReqCd: code }));
    expect(req).toMatchObject({ code, requiresReturn: false, legend });
  });

  it('reads 01 as a return required, 02 as the e-Postcard, 03 as ambiguous', () => {
    expect(irsFilingRequirement(facts())).toMatchObject({ requiresReturn: true, postcard: false });
    expect(irsFilingRequirement(facts({ filingReqCd: '02' }))).toMatchObject({
      requiresReturn: true,
      postcard: true,
    });
    expect(irsFilingRequirement(facts({ filingReqCd: '03' }))).toMatchObject({
      requiresReturn: true,
      ambiguous: true,
    });
  });

  /** 00 means no Form 990; a private foundation still owes a 990-PF. */
  it('never reads code 00 as an all clear for a private foundation', () => {
    const req = irsFilingRequirement(facts({ filingReqCd: '00', pfFilingReqCd: '1' }));
    expect(req?.requiresReturn).toBe(true);
    expect(req?.legend).toContain('990-PF');
  });

  it('derives nothing from an unknown code or an unmodelled PF code', () => {
    expect(irsFilingRequirement(facts({ filingReqCd: '99' }))).toBeNull();
    expect(irsFilingRequirement(facts({ filingReqCd: '06', pfFilingReqCd: '2' }))).toBeNull();
    expect(irsFilingRequirement(facts({ filingReqCd: null }))).toBeNull();
    expect(irsFilingRequirement(null)).toBeNull();
  });
});
