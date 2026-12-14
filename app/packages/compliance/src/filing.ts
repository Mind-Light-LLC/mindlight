/**
 * Federal annual-return obligations, derived from the organization's own
 * fiscal calendar and receipts.
 *
 * The distinction this file is built around: `filings: null` means we have no
 * source of filing history, and `filings: []` means we looked and the
 * organization has filed nothing. Those produce very different verdicts, and
 * collapsing them is how a surface ends up telling an organization it is three
 * years from losing exempt status because nobody has wired the data up yet.
 */

import { AUTHORITIES } from './authorities.ts';
import { isoDay, longDate, usd } from './format.ts';
import { ruleInForce, US_FILING_RULES, type FilingRules } from './filingRules.ts';
import {
  fiscalYearEvidence,
  irsCodeEvidence,
  notRequiredByIrs,
  type FiscalYearSource,
  type IrsFilingRequirement,
  type ObligationBase,
} from './irsRecord.ts';
import type { Evidence, Obligation } from './types.ts';

/** The return an organization owes, by IRS receipt and asset thresholds. */
export type FormType = '990-N' | '990-EZ' | '990';

export type FilingRecord = {
  /** Calendar year the fiscal period ENDS in. */
  fiscalYear: number;
  form: FormType;
  /** ISO timestamp. */
  filedAt: string;
};

export type FilingInput = {
  /** 1-12. Resolve it with `resolveFiscalYear`, which prefers the IRS record. */
  fiscalYearStartMonth: number | null;
  /**
   * Where `fiscalYearStartMonth` came from, stated in the evidence so a reader
   * can see whether the date rests on the IRS record or on a workspace setting.
   */
  fiscalYearSource?: FiscalYearSource | null;
  /** What the IRS filing requirement code says, when the organization has a BMF row. */
  irsFilingRequirement?: IrsFilingRequirement | null;
  grossReceipts: number | null;
  totalAssets: number | null;
  /** null when no filing-history source is wired. [] when there genuinely are none. */
  filings: FilingRecord[] | null;
  /** A public URL for the organization's returns, when one is published. */
  publicReturnUrl: string | null;
  asOf: Date;
};

/**
 * Consecutive missed years that revoke exempt status under IRC 6033(j). The
 * receipts and asset thresholds that used to sit beside this constant now live
 * in `filingRules.ts` as dated windows, because they changed in 2008, 2009 and
 * 2010 and a constant cannot say when.
 */
export const AUTO_REVOCATION_YEARS = US_FILING_RULES.autoRevocation.value;
/** How far ahead of a deadline an obligation starts reading as at risk. */
export const DEADLINE_WARNING_DAYS = 90;

const DAY_MS = 86_400_000;

/**
 * The fiscal period that most recently ENDED as of `asOf`, and the date its
 * return comes due: the 15th day of the 5th month after the period end, per the
 * Form 990 instructions (`rules.dueDate`). A June 30 year end lands on
 * November 15, a December 31 year end on May 15, which is the arithmetic a
 * reader will check first.
 */
export function lastClosedFiscalPeriod(
  startMonth: number,
  asOf: Date,
  rules: FilingRules = US_FILING_RULES,
): { periodStart: Date; periodEnd: Date; dueAt: Date; fiscalYear: number } {
  const m = startMonth - 1;
  // Starts two years back on purpose, then walks forward while the NEXT period
  // has also closed. Seeding at `year - 1` looks right and is not: for a June 30
  // year end read in May, the period beginning last year has not closed yet, and
  // this loop only ever walks forward, so it would hand back a period still in
  // progress and a due date that has not been set.
  let beginYear = asOf.getUTCFullYear() - 2;
  while (Date.UTC(beginYear + 2, m, 1) - DAY_MS <= asOf.getTime()) beginYear += 1;

  const periodStart = new Date(Date.UTC(beginYear, m, 1));
  const periodEnd = new Date(Date.UTC(beginYear + 1, m, 1) - DAY_MS);
  const endMonth = periodEnd.getUTCMonth();
  const { monthsAfterPeriodEnd: months, day } = rules.dueDate;
  const dueAt = new Date(
    Date.UTC(
      periodEnd.getUTCFullYear() + Math.floor((endMonth + months) / 12),
      (endMonth + months) % 12,
      day,
    ),
  );
  return { periodStart, periodEnd, dueAt, fiscalYear: periodEnd.getUTCFullYear() };
}

/**
 * Which return the receipts and assets require, or null when receipts are
 * unknown or no threshold window is in force on the governing date. The IRS
 * keys form-year thresholds on the tax year BEGINNING ("tax years beginning on
 * or after January 1, 2010"), so the governing date is the period START; it
 * defaults to today only for callers that have no period.
 */
export function requiredForm(
  grossReceipts: number | null,
  totalAssets: number | null,
  options: { periodStart?: Date; rules?: FilingRules } = {},
): FormType | null {
  if (grossReceipts === null || !Number.isFinite(grossReceipts)) return null;
  const rules = options.rules ?? US_FILING_RULES;
  const on = options.periodStart ?? new Date();
  const postcard = ruleInForce(rules.postcardCeiling, on);
  const floor = ruleInForce(rules.fullReturnFloor, on);
  if (!postcard || !floor) return null;
  if (grossReceipts <= postcard.value) return '990-N';
  const assets = Number.isFinite(totalAssets ?? NaN) ? (totalAssets as number) : Infinity;
  const { grossReceipts: receiptsFloor, totalAssets: assetsFloor, inclusive } = floor.value;
  const overReceipts = inclusive ? grossReceipts >= receiptsFloor : grossReceipts > receiptsFloor;
  const overAssets = inclusive ? assets >= assetsFloor : assets > assetsFloor;
  return overReceipts || overAssets ? '990' : '990-EZ';
}

function annualReturn(input: FilingInput): Obligation {
  const base: ObligationBase = {
    id: 'filing.annual-return',
    domain: 'filing' as const,
    title: 'Annual return to the IRS',
    authority: AUTHORITIES.annualReturn,
  };
  const req = input.irsFilingRequirement ?? null;
  if (req && !req.requiresReturn) return notRequiredByIrs(base, req);

  if (input.fiscalYearStartMonth === null) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding:
        'We do not know when your fiscal year ends, so we cannot tell you when your return is due.',
      evidence: [],
      remedy: { action: 'connect-source', label: 'Set your fiscal year end', target: 'financials' },
      dueAt: null,
    };
  }

  const period = lastClosedFiscalPeriod(input.fiscalYearStartMonth, input.asOf);
  // Receipts decide the form when we have them; otherwise the IRS code 02 still
  // names the e-Postcard, which is the IRS's own classification of the org.
  const form =
    requiredForm(input.grossReceipts, input.totalAssets, {
      periodStart: period.periodStart,
    }) ?? (req?.postcard ? '990-N' : null);
  const evidence: Evidence[] = [
    ...fiscalYearEvidence(input.fiscalYearSource ?? null, longDate(period.periodEnd)),
    {
      label: 'Gross receipts',
      value: input.grossReceipts === null ? 'Not available' : usd(input.grossReceipts),
      source: 'financials',
    },
    ...(req ? [irsCodeEvidence(req)] : []),
  ];
  const formName = form ? `Form ${form}` : 'your annual return';
  // Sentence case when the name opens a finding. Read against live data the
  // headline came out as "your annual return for the year ended...", because
  // the fallback is a noun phrase rather than a proper name and every branch
  // below starts its sentence with it.
  const FormName = formName.charAt(0).toUpperCase() + formName.slice(1);
  const dueAt = isoDay(period.dueAt);
  const daysToDue = Math.ceil((period.dueAt.getTime() - input.asOf.getTime()) / DAY_MS);

  // Code 03: a central organization may file one group return that covers this
  // one. The code cannot say whether it does, so no filing record can settle it.
  if (req?.ambiguous) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: `${FormName} for the year ended ${longDate(period.periodEnd)} is due ${longDate(period.dueAt)} unless a group return filed by your central organization covers you. The IRS record does not say which.`,
      evidence,
      remedy: {
        action: 'record-filing',
        label: 'Confirm whether a group return covers you',
        target: 'financials',
      },
      dueAt,
    };
  }

  if (input.filings === null) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: `${FormName} for the year ended ${longDate(period.periodEnd)} is due ${longDate(period.dueAt)}. We hold no record of whether it was filed.`,
      evidence,
      remedy: {
        action: 'record-filing',
        label: 'Record your filing history',
        target: 'financials',
      },
      dueAt,
    };
  }

  const filed = input.filings.some((f) => f.fiscalYear === period.fiscalYear);
  if (filed) {
    const record = input.filings.find((f) => f.fiscalYear === period.fiscalYear);
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: `Form ${record?.form ?? form ?? '990'} for the year ended ${longDate(period.periodEnd)} is on file.`,
      evidence: [
        ...evidence,
        {
          label: 'Filed',
          value: record ? longDate(new Date(record.filedAt)) : 'Recorded',
          source: 'financials' as const,
        },
      ],
      remedy: null,
      dueAt,
    };
  }

  if (daysToDue < 0) {
    return {
      ...base,
      status: 'unmet',
      severity: 'high',
      finding: `${FormName} for the year ended ${longDate(period.periodEnd)} was due ${longDate(period.dueAt)} and we have no record that it was filed.`,
      evidence,
      remedy: {
        action: 'record-filing',
        label: `File or record ${formName}`,
        target: 'financials',
      },
      dueAt,
    };
  }

  if (daysToDue <= DEADLINE_WARNING_DAYS) {
    return {
      ...base,
      status: 'at_risk',
      severity: 'medium',
      finding: `${FormName} for the year ended ${longDate(period.periodEnd)} is due in ${daysToDue} days, on ${longDate(period.dueAt)}.`,
      evidence,
      remedy: { action: 'record-filing', label: `Prepare ${formName}`, target: 'financials' },
      dueAt,
    };
  }

  return {
    ...base,
    status: 'met',
    severity: null,
    finding: `${FormName} for the year ended ${longDate(period.periodEnd)} is not due until ${longDate(period.dueAt)}.`,
    evidence,
    remedy: null,
    dueAt,
  };
}

function autoRevocation(input: FilingInput): Obligation {
  const base: ObligationBase = {
    id: 'filing.auto-revocation',
    domain: 'filing' as const,
    title: 'Exempt status at risk from missed filings',
    authority: AUTHORITIES.autoRevocation,
  };
  // IRC 6033(j) revokes for failing to file a REQUIRED return; none is required.
  const req = input.irsFilingRequirement ?? null;
  if (req && !req.requiresReturn) return notRequiredByIrs(base, req);

  if (input.filings === null || input.fiscalYearStartMonth === null) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding:
        'Three consecutive missed returns revoke exempt status automatically. We hold no filing history to check this against.',
      evidence: [],
      remedy: {
        action: 'record-filing',
        label: 'Record your filing history',
        target: 'financials',
      },
      dueAt: null,
    };
  }

  const period = lastClosedFiscalPeriod(input.fiscalYearStartMonth, input.asOf);
  const filedYears = new Set(input.filings.map((f) => f.fiscalYear));
  let missed = 0;
  for (let year = period.fiscalYear; year > period.fiscalYear - AUTO_REVOCATION_YEARS; year -= 1) {
    if (filedYears.has(year)) break;
    missed += 1;
  }

  const evidence = [
    {
      label: 'Consecutive years with no filing on record',
      value: String(missed),
      source: 'financials' as const,
    },
  ];

  if (missed >= AUTO_REVOCATION_YEARS) {
    return {
      ...base,
      status: 'unmet',
      severity: 'critical',
      finding: `We have no filing on record for the last ${missed} years. Three consecutive missed returns revoke exempt status automatically.`,
      evidence,
      remedy: {
        action: 'record-filing',
        label: 'Check your status with the IRS',
        target: 'financials',
      },
      dueAt: null,
    };
  }

  if (missed === AUTO_REVOCATION_YEARS - 1) {
    return {
      ...base,
      status: 'at_risk',
      severity: 'critical',
      finding: `Two consecutive years have no filing on record. A third missed return revokes exempt status automatically.`,
      evidence,
      remedy: {
        action: 'record-filing',
        label: 'File the outstanding returns',
        target: 'financials',
      },
      dueAt: null,
    };
  }

  return {
    ...base,
    status: 'met',
    severity: null,
    finding:
      'Your filing history has no run of missed returns that would put exempt status at risk.',
    evidence,
    remedy: null,
    dueAt: null,
  };
}

function publicInspection(input: FilingInput): Obligation {
  const base = {
    id: 'filing.public-inspection',
    domain: 'filing' as const,
    title: 'Returns available to the public',
    authority: AUTHORITIES.publicInspection,
  };

  if (input.publicReturnUrl) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: 'Your annual return is published where anyone can read it.',
      evidence: [{ label: 'Published at', value: input.publicReturnUrl, source: 'verification' }],
      remedy: null,
      dueAt: null,
    };
  }

  return {
    ...base,
    status: 'unknown',
    severity: null,
    finding:
      'The law lets you satisfy this by handing over copies on request, so not publishing is not a failure. We cannot see how you handle requests, and publishing is the only version we can check.',
    evidence: [],
    remedy: {
      action: 'record-filing',
      label: 'Publish your annual return',
      target: 'verification',
    },
    dueAt: null,
  };
}

/** Every federal filing obligation, in the order a reader should meet them. */
export function evaluateFiling(input: FilingInput): Obligation[] {
  return [annualReturn(input), autoRevocation(input), publicInspection(input)];
}
