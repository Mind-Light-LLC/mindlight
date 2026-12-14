/**
 * What the IRS's own record says about an organization's annual return: the
 * accounting period (fiscal year end month) and the filing requirement code,
 * from the Exempt Organizations Business Master File (EO BMF) extract.
 *
 * Why this file exists (CMP-1, CMP-3, 2026-09-24). The engine used to take the
 * fiscal year from `nonprofits.fiscal_year_start_month`, a column whose DEFAULT
 * is 1 and which read 1 on 630 of 630 real organizations. 134 of the 374 that
 * match a BMF row carry a different ACCT_PD, so a September year end was told
 * its return was due May 15 instead of February 15. And no input said which
 * organizations owe no return at all, so churches (code 06) and religious
 * organizations (code 13) were handed a Form 990 deadline the IRS says they do
 * not have. A due date derived from a column default is a generated verdict.
 *
 * Both runtimes call these functions on the same raw BMF payload, so the
 * Compliance tab and Phil cannot disagree about the same organization.
 *
 * Every code below was checked on 2026-09-24 against the IRS EO BMF information
 * sheet (`EO_BMF_INFO_URL`), "FILING REQUIREMENT CODE", "PF FILING REQUIREMENT
 * CODE" and "ACCOUNTING PERIOD". A code not in the table derives no
 * requirement, so the engine keeps its generic answer rather than guessing.
 */

import type { Authority, Evidence, Obligation } from './types.ts';

export const EO_BMF_INFO_URL = 'https://www.irs.gov/pub/foia/ig/tege/eo-info.pdf';

/** The three BMF fields the filing rules read, as the IRS extract spells them. */
export type IrsBmfFacts = {
  /** ACCT_PD: the month the fiscal year ENDS, '01'..'12'. */
  acctPd: string | null;
  /** FILING_REQ_CD: the primary return the organization is required to file. */
  filingReqCd: string | null;
  /** PF_FILING_REQ_CD: '1' when the organization files Form 990-PF. */
  pfFilingReqCd: string | null;
};

/** Where the fiscal year end the engine used came from. */
export type FiscalYearSource =
  { kind: 'irs-bmf'; accountingPeriod: string } | { kind: 'organization-setting' };

/** What the IRS filing requirement code says this organization owes. */
export type IrsFilingRequirement = {
  code: string;
  /** False when the IRS says no annual information return is required. */
  requiresReturn: boolean;
  /** True when the code alone cannot settle whether this organization files. */
  ambiguous: boolean;
  /** True when the code names the Form 990-N e-Postcard. */
  postcard: boolean;
  /** The IRS legend for the code, as the information sheet states it. */
  legend: string;
};

type CodeRule = Omit<IrsFilingRequirement, 'code'>;

const rule = (legend: string, over: Partial<CodeRule> = {}): CodeRule => ({
  legend,
  requiresReturn: true,
  ambiguous: false,
  postcard: false,
  ...over,
});

/** FILING_REQ_CD legend, from the IRS EO BMF information sheet. */
const FILING_REQ_CODES: Readonly<Record<string, CodeRule>> = {
  '00': rule('Not required to file (all other)', { requiresReturn: false }),
  '01': rule('Form 990 (all other) or Form 990-EZ return'),
  '02': rule('Required to file Form 990-N', { postcard: true }),
  '03': rule('Group return', { ambiguous: true }),
  '04': rule('Required to file Form 990-BL, Black Lung Trusts'),
  '06': rule('Not required to file (church)', { requiresReturn: false }),
  '07': rule('Government 501(c)(1)', { requiresReturn: false }),
  '13': rule('Not required to file (religious organization)', { requiresReturn: false }),
  '14': rule('Not required to file (instrumentalities of states or political subdivisions)', {
    requiresReturn: false,
  }),
};

const text = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

/**
 * The three fields from a raw `nonprofits_bmf_raw.payload`, or null when the
 * payload is not an object. A missing field stays null; nothing is defaulted.
 */
export function bmfFactsFromPayload(payload: unknown): IrsBmfFacts | null {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const p = payload as Record<string, unknown>;
  return {
    acctPd: text(p.ACCT_PD),
    filingReqCd: text(p.FILING_REQ_CD),
    pfFilingReqCd: text(p.PF_FILING_REQ_CD),
  };
}

/** ACCT_PD '01'..'12' as the 1-12 month the fiscal year ends, or null. */
export function accountingPeriodEndMonth(acctPd: string | null): number | null {
  if (acctPd === null || !/^\d{1,2}$/.test(acctPd.trim())) return null;
  const month = Number(acctPd.trim());
  return month >= 1 && month <= 12 ? month : null;
}

/**
 * The fiscal year start month the engine should use, and where it came from.
 *
 * The IRS accounting period wins when it parses: the column holds its default
 * on every real row, so it cannot outrank the IRS record. The column is the
 * fallback, and says so, because nobody can tell from the row whether a person
 * set it. Neither source is a null month, which the engine reads as unknown.
 */
export function resolveFiscalYear(
  bmf: IrsBmfFacts | null,
  settingStartMonth: number | null,
): { startMonth: number | null; source: FiscalYearSource | null } {
  const endMonth = accountingPeriodEndMonth(bmf?.acctPd ?? null);
  if (endMonth !== null && bmf?.acctPd) {
    return {
      startMonth: (endMonth % 12) + 1,
      source: { kind: 'irs-bmf', accountingPeriod: bmf.acctPd },
    };
  }
  if (settingStartMonth !== null) {
    return { startMonth: settingStartMonth, source: { kind: 'organization-setting' } };
  }
  return { startMonth: null, source: null };
}

/**
 * What the filing requirement code says, or null when it says nothing we model.
 *
 * PF_FILING_REQ_CD is read FIRST. A private foundation carries FILING_REQ_CD
 * 00 ("not required to file" a Form 990) while it owes a Form 990-PF, so
 * reading 00 alone would hand a foundation a false all clear. A PF code other
 * than '0' or '1' is not in the legend, so it derives nothing.
 */
export function irsFilingRequirement(bmf: IrsBmfFacts | null): IrsFilingRequirement | null {
  const code = bmf?.filingReqCd ?? null;
  if (code === null) return null;
  const pf = bmf?.pfFilingReqCd ?? null;
  if (pf === '1') {
    return {
      code,
      legend: 'Form 990-PF return (private foundation)',
      requiresReturn: true,
      ambiguous: false,
      postcard: false,
    };
  }
  if (pf !== null && pf !== '0') return null;
  const known = FILING_REQ_CODES[code];
  return known ? { code, ...known } : null;
}

/** The citation for a verdict that rests on the IRS filing requirement code. */
export function irsFilingCodeAuthority(requirement: IrsFilingRequirement): Authority {
  return {
    citation: `IRS EO Business Master File, filing requirement code ${requirement.code}`,
    requirement: `The IRS record codes this organization "${requirement.legend}".`,
    url: EO_BMF_INFO_URL,
  };
}

export type ObligationBase = Pick<Obligation, 'id' | 'domain' | 'title' | 'authority'>;

export function irsCodeEvidence(req: IrsFilingRequirement): Evidence {
  return {
    label: 'IRS filing requirement code',
    value: `${req.code}: ${req.legend}`,
    source: 'verification',
  };
}

/**
 * The IRS says this organization owes no annual return (a church, a religious
 * organization, a government unit, code 00 without a 990-PF). The rule does not
 * bind it, so the verdict is `not_applicable`, cited to the code itself.
 */
export function notRequiredByIrs(base: ObligationBase, req: IrsFilingRequirement): Obligation {
  return {
    ...base,
    authority: irsFilingCodeAuthority(req),
    status: 'not_applicable',
    severity: null,
    finding: `The IRS record codes this organization "${req.legend}", so it owes no annual return.`,
    evidence: [irsCodeEvidence(req)],
    remedy: null,
    dueAt: null,
  };
}

/**
 * The fiscal year end as evidence, with the source it came from, so a reader
 * can see whether a due date rests on the IRS record or on a workspace setting.
 * A caller that states no source keeps the older single line.
 */
export function fiscalYearEvidence(
  source: FiscalYearSource | null,
  periodEndLabel: string,
): Evidence[] {
  if (source === null) {
    return [{ label: 'Fiscal year ended', value: periodEndLabel, source: 'financials' }];
  }
  if (source.kind === 'irs-bmf') {
    return [
      { label: 'Fiscal year ended', value: periodEndLabel, source: 'verification' },
      {
        label: 'Fiscal year end from',
        value: `IRS record, accounting period ${source.accountingPeriod}`,
        source: 'verification',
      },
    ];
  }
  return [
    { label: 'Fiscal year ended', value: periodEndLabel, source: 'settings' },
    {
      label: 'Fiscal year end from',
      value: 'Workspace setting, not confirmed by an IRS record',
      source: 'settings',
    },
  ];
}
