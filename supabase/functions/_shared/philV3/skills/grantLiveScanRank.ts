/**
 * The live lookup's RANKING. Pure, no model: a deterministic score out of 100 from
 * deadline window, geography, eligibility, amount against budget, and source
 * authority, with a one-line reason built from the same parts. Unknown scores neutral.
 * No `any`. No em dashes.
 */

import { EMPTY_FACTS, type CandidateFacts } from './grantDiscoveryLadder.io.ts';
import type { VerifiedLiveScanRow } from './grantLiveScan.io.ts';
import { stateName, type LookupProfile } from './grantLiveScanPlan.ts';

const WEIGHTS = { deadline: 25, geography: 25, eligibility: 25, amount: 10, authority: 15 };
type Part = { component: keyof typeof WEIGHTS; value: number; phrase: string };
const part = (component: Part['component'], value: number, phrase: string): Part => ({
  component,
  value,
  phrase,
});

function deadlinePart(row: VerifiedLiveScanRow, facts: CandidateFacts, now: Date): Part {
  if (facts.rolling === true || /rolling/i.test(row.deadline)) {
    return part('deadline', 0.7, 'accepts applications year round');
  }
  const parsed = Date.parse(row.deadline);
  if (!Number.isFinite(parsed)) return part('deadline', 0.4, 'deadline not stated');
  const days = Math.max(0, Math.ceil((parsed - now.getTime()) / 86_400_000));
  const value = days < 7 ? 0.3 : days <= 60 ? 1 : days <= 120 ? 0.8 : 0.5;
  return part('deadline', value, `due in ${days} days`);
}

function geographyPart(row: VerifiedLiveScanRow, facts: CandidateFacts, org: LookupProfile): Part {
  if (row.source === 'grants_gov') return part('geography', 0.6, 'federal, open nationwide');
  const text = [row.title, row.funderName, row.whyFit, ...facts.geographies]
    .join(' ')
    .toLowerCase();
  if (org.city && text.includes(org.city.toLowerCase())) {
    return part('geography', 1, `names ${org.city}`);
  }
  const state = org.state ? stateName(org.state) : '';
  if (state && text.includes(state.toLowerCase())) return part('geography', 0.9, `names ${state}`);
  if (state && facts.geographies.length > 0)
    return part('geography', 0.1, 'funds a different area');
  return part('geography', 0.5, 'geography not stated');
}

function eligibilityPart(facts: CandidateFacts): Part {
  if (facts.invitationOnly === true) return part('eligibility', 0, 'invitation only');
  const types = facts.eligibleApplicantTypes.map((type) => type.toLowerCase());
  if (types.some((type) => type.includes('nonprofit') || type.includes('501'))) {
    return part('eligibility', 1, 'nonprofits may apply');
  }
  if (types.length > 0) return part('eligibility', 0.2, 'lead applicant may not be a nonprofit');
  return part('eligibility', 0.5, 'eligibility not stated');
}

function amountPart(facts: CandidateFacts, org: LookupProfile): Part {
  const max = facts.amountMax;
  if (max === null) return part('amount', 0.5, 'amount not stated');
  const phrase = `awards up to $${max.toLocaleString('en-US')}`;
  if (org.annualBudget === null || org.annualBudget <= 0) return part('amount', 0.5, phrase);
  const share = max / org.annualBudget;
  return part('amount', share > 0.5 ? 0.3 : share >= 0.005 ? 1 : 0.6, phrase);
}

function authorityPart(row: VerifiedLiveScanRow): Part {
  if (row.source === 'grants_gov') return part('authority', 1, 'Grants.gov listing');
  if (row.confirmed) return part('authority', 0.9, 'funder page read this turn');
  const gov = /^https?:\/\/[^/]+\.gov(?:[:/]|$)/i.test(row.applicationUrl);
  return gov ? part('authority', 0.8, 'government page') : part('authority', 0.6, 'cited web page');
}

/** Score one row. Deterministic for a given row, facts, profile, and clock. */
export function scoreLookupRow(
  row: VerifiedLiveScanRow,
  facts: CandidateFacts,
  org: LookupProfile,
  now: Date,
): { score: number; reason: string } {
  const parts = [
    deadlinePart(row, facts, now),
    geographyPart(row, facts, org),
    eligibilityPart(facts),
    amountPart(facts, org),
  ];
  const authority = authorityPart(row);
  const weighted = (p: Part) => WEIGHTS[p.component] * p.value;
  const score = Math.round([...parts, authority].reduce((sum, p) => sum + weighted(p), 0));
  const lead = [...parts]
    .sort((a, b) => weighted(b) - weighted(a))
    .slice(0, 3)
    .map((p) => p.phrase)
    .join('; ');
  const reason = `${lead.charAt(0).toUpperCase()}${lead.slice(1)} (source: ${authority.phrase}).`;
  return { score, reason };
}

/** Attach score and reason to every row, best first. Stable on ties. */
export function rankLookupRows(
  rows: readonly VerifiedLiveScanRow[],
  facts: ReadonlyMap<string, CandidateFacts>,
  org: LookupProfile,
  now: Date,
): VerifiedLiveScanRow[] {
  return rows
    .map((row) => ({
      ...row,
      lookup: scoreLookupRow(row, facts.get(row.urlKey) ?? EMPTY_FACTS, org, now),
    }))
    .sort((a, b) => b.lookup.score - a.lookup.score);
}
