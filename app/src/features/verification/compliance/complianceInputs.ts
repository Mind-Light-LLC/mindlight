/**
 * Coercion from live database rows into the obligation engine's narrow inputs.
 *
 * The engine is pure and strongly typed; the workspace hands rows around as
 * untyped records. This is the one place that gap is crossed, and it crosses it
 * the same way `toVerificationFields` does: anything missing or mistyped becomes
 * null, so the engine reads `unknown` and reports that it could not judge, which
 * is true. Coercing a missing number to 0 would be the dangerous direction: it
 * turns "we have no idea what your receipts are" into "your receipts are zero,
 * so you owe a 990-N".
 *
 * Kept pure and separate from the hook so every one of these decisions is
 * testable without a database or a React tree.
 */

import type { ComplianceAttestationRow } from '@api/domains/complianceAttestations';
import {
  bmfFactsFromPayload,
  irsFilingRequirement,
  resolveFiscalYear,
  type AllocationRow,
  type BoardMemberRow,
  type FilingInput,
  type FundRow,
  type GovernanceInput,
  type GrantRow,
  type PolicyAttestation,
} from '@mindlight/compliance';

export type Row = Record<string, unknown>;

const str = (row: Row, key: string): string | null => {
  const v = row[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
};

const num = (row: Row, key: string): number | null => {
  const v = row[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const bool = (row: Row, key: string): boolean | null => {
  const v = row[key];
  return typeof v === 'boolean' ? v : null;
};

const strArray = (row: Row, key: string): string[] | null => {
  const v = row[key];
  if (!Array.isArray(v)) return null;
  const items = v.filter((i): i is string => typeof i === 'string' && i.length > 0);
  return items.length > 0 ? items : null;
};

/**
 * Filing inputs from the organization row.
 *
 * `grossReceipts` and `totalAssets` are deliberately NOT read from
 * `nonprofits.annual_revenue` or `revenue`. Those columns hold enrichment
 * estimates about the organization, not figures from its own books, and using
 * an estimate to decide which federal return somebody owes is exactly the kind
 * of unfounded verdict this engine replaced. Complete receipts need the
 * financials aggregation, so until a caller supplies real totals these stay
 * null and the engine reports the due date without naming a form. An
 * UNDERCOUNT is the dangerous direction here: it would tell a 990-EZ filer they
 * owe the postcard.
 *
 * The fiscal year and whether a return is owed at all come from the IRS
 * record first (CMP-1, CMP-3): `irsRecord` is the organization's BMF fields
 * keyed as the IRS names them (`ACCT_PD`, `FILING_REQ_CD`,
 * `PF_FILING_REQ_CD`), the same shape Phil reads on the Edge.
 * `fiscal_year_start_month` is its column default (1) on every real row, so it
 * is only the fallback, and the evidence says which one the date rests on.
 */
export function toFilingInput(
  nonprofit: Row | null | undefined,
  totals: { grossReceipts: number | null; totalAssets: number | null } | null,
  asOf: Date,
  irsRecord: unknown = null,
): FilingInput {
  const row = nonprofit ?? {};
  const startMonth = num(row, 'fiscal_year_start_month');
  const valid = startMonth !== null && startMonth >= 1 && startMonth <= 12;
  const irs = bmfFactsFromPayload(irsRecord);
  const fiscal = resolveFiscalYear(irs, valid ? Math.trunc(startMonth) : null);
  return {
    fiscalYearStartMonth: fiscal.startMonth,
    fiscalYearSource: fiscal.source,
    irsFilingRequirement: irsFilingRequirement(irs),
    grossReceipts: totals?.grossReceipts ?? null,
    totalAssets: totals?.totalAssets ?? null,
    // No filing-history source exists yet. null says so; [] would claim we
    // looked and found nothing filed, which reads as three years of misses.
    filings: null,
    publicReturnUrl: str(row, 'tax_form_990_url'),
    asOf,
  };
}

export function toBoardMembers(rows: Row[] | null | undefined): BoardMemberRow[] | null {
  if (!Array.isArray(rows)) return null;
  return rows.map((row, index) => ({
    id: str(row, 'id') ?? `board-${index}`,
    name: str(row, 'name') ?? 'Unnamed member',
    role: str(row, 'role') ?? 'Director',
    is_active: bool(row, 'is_active'),
    start_date: str(row, 'start_date'),
    end_date: str(row, 'end_date'),
    email: str(row, 'email'),
  }));
}

/**
 * Emails of the people the organization pays, used to derive board independence.
 *
 * Compensation is read from `nonprofit_team.salary`, the only column that
 * records it. The important branch is the empty one: when NOBODY on the roster
 * has a salary recorded, this returns null rather than an empty list. An empty
 * list would say "we checked payroll and no director is on it", and the
 * governance rule would report a fully independent board for every
 * organization that simply has not entered salaries. Independence has to be
 * unmeasurable until payroll is actually knowable.
 *
 * A team row with no email cannot be matched to a director, so it is dropped:
 * a blank on both sides must never read as a match.
 */
export function toCompensatedEmails(rows: Row[] | null | undefined): string[] | null {
  if (!Array.isArray(rows)) return null;
  const paid = rows.filter((row) => (num(row, 'salary') ?? 0) > 0);
  if (paid.length === 0) return null;
  return paid
    .map((row) => str(row, 'invite_email'))
    .filter((email): email is string => Boolean(email));
}

/**
 * Recorded answers to the Part VI policy questions.
 *
 * The null branch is the honest one and it is easy to lose: `null` means we
 * could not read the attestation trail at all, and `[]` means we read it and
 * the organization has answered nothing. Both leave every policy `unknown`
 * today, but they stop meaning the same thing the moment one question is
 * answered, and collapsing them now would hide a failed read behind a
 * half-filled list.
 */
export function toPolicyAttestations(
  rows: ComplianceAttestationRow[] | null | undefined,
): PolicyAttestation[] | null {
  if (!Array.isArray(rows)) return null;
  return rows.map((row) => ({
    policy: row.policy,
    attestedBy: row.attestedByName,
    attestedAt: row.attestedAt,
    documentUrl: row.documentUrl,
  }));
}

export function toGovernanceInput(
  board: Row[] | null | undefined,
  team: Row[] | null | undefined,
  attestations: ComplianceAttestationRow[] | null | undefined,
  asOf: Date,
): GovernanceInput {
  return {
    board: toBoardMembers(board),
    compensatedEmails: toCompensatedEmails(team),
    attestations: toPolicyAttestations(attestations),
    asOf,
  };
}

export function toFundRows(rows: Row[] | null | undefined): FundRow[] | null {
  if (!Array.isArray(rows)) return null;
  return rows.map((row, index) => ({
    id: str(row, 'id') ?? `fund-${index}`,
    name: str(row, 'name') ?? 'Unnamed fund',
    balance: num(row, 'balance') ?? 0,
    restriction_type: str(row, 'restriction_type'),
    net_asset_class: str(row, 'net_asset_class'),
    is_board_designated: bool(row, 'is_board_designated') === true,
    expires_at: str(row, 'expires_at'),
    status: str(row, 'status') ?? 'active',
  }));
}

export function toGrantRows(rows: Row[] | null | undefined): GrantRow[] | null {
  if (!Array.isArray(rows)) return null;
  return rows.map((row, index) => ({
    id: str(row, 'id') ?? `grant-${index}`,
    funder_name: str(row, 'funder_name') ?? 'Unnamed funder',
    grant_name: str(row, 'grant_name') ?? str(row, 'title'),
    amount_requested: num(row, 'amount_requested'),
    allowed_cost_categories: strArray(row, 'allowed_cost_categories'),
    project_period_start: str(row, 'project_period_start'),
    project_period_end: str(row, 'project_period_end'),
  }));
}

export function toAllocationRows(rows: Row[] | null | undefined): AllocationRow[] | null {
  if (!Array.isArray(rows)) return null;
  return rows.map((row, index) => ({
    id: str(row, 'id') ?? `allocation-${index}`,
    grant_id: str(row, 'grant_id') ?? '',
    allocated_amount: num(row, 'allocated_amount') ?? 0,
    cost_category: str(row, 'cost_category'),
    cost_categories: strArray(row, 'cost_categories'),
    time_window_start: str(row, 'time_window_start'),
    time_window_end: str(row, 'time_window_end'),
    status: str(row, 'status') ?? 'proposed',
    // Passed through untouched: `hasEvidence` in the engine owns what counts,
    // and re-deciding it here would put the rule in two places.
    evidence: row.evidence,
    restriction_basis: str(row, 'restriction_basis'),
  }));
}
