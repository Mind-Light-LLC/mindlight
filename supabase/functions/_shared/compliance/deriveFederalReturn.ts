// Compliance spine — S0 federal derivation.
//
//   (BMF fingerprint, asOf) → what federal annual return you owe, and when
//
// Pure: no I/O, no ambient clock, no model. Every branch appends to `trace` so
// any answer can be replayed back to the BMF row that produced it.

import {
  AUTHORITY,
  EZ_GROSS_RECEIPTS_CEILING,
  EZ_TOTAL_ASSETS_CEILING,
  FILING_REQ_RULES,
  PF_CODES_MODELLED,
  PF_FILING_REQUIRED,
  STATUS_ACTIVE_EXEMPT,
} from './federalRules.ts';
import { nextFederalReturnDates, parseAcctPd } from './dueDate.ts';
import type {
  BmfFingerprint,
  FederalDerivation,
  FederalForm,
  FederalReturnObligation,
  RuleAuthority,
} from './types.ts';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const FORM_LABELS: Record<FederalForm, string> = {
  '990': 'Form 990',
  '990-EZ': 'Form 990-EZ',
  '990-N': 'Form 990-N (e-Postcard)',
  '990-PF': 'Form 990-PF',
  '990-BL': 'Form 990-BL',
};

function labelFor(forms: FederalForm[]): string {
  return forms.map((f) => FORM_LABELS[f]).join(' or ');
}

/**
 * Narrows 990 vs 990-EZ using the org's own figures. The BMF cannot settle this
 * (REVENUE_AMT/ASSET_AMT are frequently blank), so absent real numbers we stay
 * ambiguous rather than guessing the cheaper form.
 */
function narrowLongOrEz(
  fp: BmfFingerprint,
  trace: string[],
): { forms: FederalForm[]; ambiguous: boolean } {
  const { grossReceipts: gr, totalAssets: ta } = fp;
  if (gr == null || ta == null) {
    trace.push(
      'Gross receipts and total assets are not both known, so Form 990 and Form 990-EZ both ' +
        'remain possible. Supply the figures to narrow this.',
    );
    return { forms: ['990', '990-EZ'], ambiguous: true };
  }
  if (gr < EZ_GROSS_RECEIPTS_CEILING && ta < EZ_TOTAL_ASSETS_CEILING) {
    trace.push(
      `Gross receipts ${gr.toLocaleString('en-US')} is under ${EZ_GROSS_RECEIPTS_CEILING.toLocaleString('en-US')} ` +
        `and total assets ${ta.toLocaleString('en-US')} is under ${EZ_TOTAL_ASSETS_CEILING.toLocaleString('en-US')}, ` +
        'so Form 990-EZ is permitted.',
    );
    return { forms: ['990-EZ'], ambiguous: false };
  }
  trace.push(
    `Gross receipts ${gr.toLocaleString('en-US')} / total assets ${ta.toLocaleString('en-US')} exceed the ` +
      'Form 990-EZ ceilings, so the full Form 990 is required.',
  );
  return { forms: ['990'], ambiguous: false };
}

function buildObligation(
  forms: FederalForm[],
  ambiguous: boolean,
  fyEndMonth: number,
  asOf: Date,
  authority: RuleAuthority[],
  trace: string[],
): FederalReturnObligation {
  const dates = nextFederalReturnDates(fyEndMonth, asOf);
  trace.push(
    `Fiscal year ends ${dates.fiscalYearEnd}. The return is due the 15th day of the 5th month ` +
      `after that: ${dates.statutoryDueDate}.`,
  );

  // Form 8868 does not extend Form 990-N. The e-Postcard has no extension.
  const isPostcard = forms.length === 1 && forms[0] === '990-N';
  if (isPostcard) {
    trace.push('Form 990-N cannot be extended — Form 8868 does not apply to the e-Postcard.');
  } else {
    trace.push(`Form 8868 would extend the deadline six months, to ${dates.extendedDueDate}.`);
  }

  return {
    kind: 'federal-annual-return',
    form: ambiguous ? null : forms[0],
    formLabel: labelFor(forms),
    candidateForms: forms,
    certainty: ambiguous ? 'ambiguous' : 'derived',
    fiscalYearEnd: dates.fiscalYearEnd,
    statutoryDueDate: dates.statutoryDueDate,
    extensionAvailable: !isPostcard,
    extendedDueDate: isPostcard ? null : dates.extendedDueDate,
    authority: [...authority, AUTHORITY.whenToFile, AUTHORITY.revocation],
    trace,
  };
}

/**
 * Derive the next federal annual-return obligation from a BMF fingerprint.
 *
 * Returns `known-clear` only when the IRS code positively says no return is
 * required — that is an earned answer, not an absence of information. Anything
 * we cannot reason about returns `unknown`, never silence.
 */
export function deriveFederalReturn(fp: BmfFingerprint, asOf: Date): FederalDerivation {
  const trace: string[] = [];

  const status = fp.status?.trim();
  if (status && status !== STATUS_ACTIVE_EXEMPT) {
    return {
      outcome: 'unknown',
      reason:
        `BMF status is '${status}', not '${STATUS_ACTIVE_EXEMPT}' (active exempt). Filing ` +
        'obligations for a revoked, terminated, or merged organization are a different question ' +
        'and this engine does not model them.',
      trace: [`BMF STATUS = '${status}'.`],
    };
  }

  const fyEndMonth = parseAcctPd(fp.acctPd);
  if (fyEndMonth === null) {
    return {
      outcome: 'unknown',
      reason:
        `BMF ACCT_PD is '${fp.acctPd}', which is not a month 01-12. Without a fiscal year end ` +
        'there is no deadline to compute.',
      trace: [`BMF ACCT_PD = '${fp.acctPd}' (unparseable).`],
    };
  }
  trace.push(
    `BMF ACCT_PD '${fp.acctPd}' means the fiscal year ends in ${MONTH_NAMES[fyEndMonth - 1]}.`,
  );

  // Private foundation status is settled BEFORE FILING_REQ_CD, and the order is
  // load-bearing: 95.5% of orgs coded "not required to file" are foundations
  // that owe a 990-PF. Reading the codes the other way round would hand 132,905
  // foundations a false all-clear. See PF_CODES_MODELLED.
  const pf = fp.pfFilingReqCd?.trim();
  if (pf && !PF_CODES_MODELLED.includes(pf)) {
    return {
      outcome: 'unknown',
      reason:
        `BMF PF_FILING_REQ_CD is '${pf}', which this engine does not model. That field decides ` +
        'whether this org owes Form 990-PF or nothing at all, so we cannot answer either way.',
      trace: [...trace, `BMF PF_FILING_REQ_CD = '${pf}' (unmodelled).`],
    };
  }
  if (pf === PF_FILING_REQUIRED) {
    trace.push('BMF PF_FILING_REQ_CD = 1: this is a private foundation, which files Form 990-PF.');
    return {
      outcome: 'obligation',
      obligation: buildObligation(
        ['990-PF'],
        false,
        fyEndMonth,
        asOf,
        [AUTHORITY.bmfLegend, AUTHORITY.privateFoundation],
        trace,
      ),
    };
  }
  if (!pf) {
    trace.push(
      'PF_FILING_REQ_CD was not supplied. Private foundation status was not ruled out from the ' +
        'BMF, so this answer assumes the org is not a private foundation.',
    );
  }

  const code = fp.filingReqCd?.trim() ?? '';
  const rule = FILING_REQ_RULES[code];
  if (!rule) {
    return {
      outcome: 'unknown',
      reason:
        `BMF FILING_REQ_CD '${code}' is not a code this engine models. Treating an unrecognised ` +
        'code as "nothing owed" would be a false clean bill of health, so we say we do not know.',
      trace: [...trace, `BMF FILING_REQ_CD = '${code}' (unmodelled).`],
    };
  }
  trace.push(`BMF FILING_REQ_CD '${code}': ${rule.legend}.`);
  if (rule.note) trace.push(rule.note);

  if (!rule.requiresReturn) {
    return {
      outcome: 'known-clear',
      reason: `No federal annual return is required: ${rule.legend}.`,
      authority: [AUTHORITY.bmfLegend],
      trace,
    };
  }

  const authority: RuleAuthority[] = [AUTHORITY.bmfLegend];
  let forms = rule.candidateForms;
  let ambiguous = rule.ambiguous ?? false;

  if (forms.length === 1 && forms[0] === '990-N') {
    authority.push(AUTHORITY.postcard);
  } else if (!ambiguous && forms.length > 1) {
    authority.push(AUTHORITY.ezThresholds);
    const narrowed = narrowLongOrEz(fp, trace);
    forms = narrowed.forms;
    ambiguous = narrowed.ambiguous;
  }

  return {
    outcome: 'obligation',
    obligation: buildObligation(forms, ambiguous, fyEndMonth, asOf, authority, trace),
  };
}
