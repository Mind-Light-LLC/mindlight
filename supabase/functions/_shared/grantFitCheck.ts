/**
 * Eligibility Fit Check evaluator and database fact helpers (Edge / Deno).
 * No `any`, no em dashes.
 */

import {
  FIT_CHECK_RULE_EVALUATORS,
  type FitCheckReason,
  type FitCheckRuleId,
  type FitCheckStatus,
} from './grantFitCheck.rules.ts';

export type { FitCheckReason, FitCheckRuleId, FitCheckStatus };
export type GrantFitDecision = 'go' | 'no_go' | 'needs_info';

export interface FitCheckOrgContext {
  name?: string | null;
  taxStatus?: string | null;
  irsSubsection?: string | null;
  state?: string | null;
  city?: string | null;
  preferredLocations?: string[] | null;
  confirmedOperatingBudget?: number | null;
  form990AnnualRevenue?: number | null;
  form990FiscalYear?: number | null;
  hasIndependentAudit?: boolean | null;
  auditCitation?: string | null;
  canMeetMatch?: boolean | null;
  unrestrictedFundsBalance?: number | null;
  programKeywords?: string[] | null;
}

export interface FitCheckRfpContext {
  requiresIndependentAudit?: boolean | null;
  auditCitation?: string | null;
  requiresMatch?: boolean | null;
  matchRatio?: number | null;
  requiredMatchDollars?: number | null;
  requestedAwardAmount?: number | null;
  matchCitation?: string | null;
  requires501c3?: boolean | null;
  allowedTaxStatuses?: string[] | null;
  taxStatusCitation?: string | null;
  eligibleStates?: string[] | null;
  eligibleCities?: string[] | null;
  geographyCitation?: string | null;
  minOperatingBudget?: number | null;
  maxOperatingBudget?: number | null;
  budgetCitation?: string | null;
  applicationDeadline?: string | null;
  deadlineCitation?: string | null;
  focusAreas?: string[] | null;
  programAreaCitation?: string | null;
  nowIso?: string | null;
}

export interface GrantFitCheckInput {
  org: FitCheckOrgContext;
  rfp: FitCheckRfpContext;
}

export interface GrantFitCheckResult {
  decision: GrantFitDecision;
  reasons: FitCheckReason[];
  hardBlockers: FitCheckReason[];
  missingOrgFacts: string[];
  summary: string;
}

export interface ConfirmedOrgFacts {
  hasIndependentAudit: boolean | null;
  auditCitation: string | null;
  canMeetMatch: boolean | null;
  confirmedOperatingBudget: number | null;
}

function rankReason(r: FitCheckReason): number {
  if (r.isHardBlocker && r.status === 'no_go') return 0;
  if (r.isHardBlocker && r.status === 'needs_info') return 1;
  if (!r.isHardBlocker && r.status !== 'pass') return 2;
  return r.isHardBlocker && r.status === 'pass' ? 3 : 4;
}

export function sortFitCheckReasons(reasons: readonly FitCheckReason[]): FitCheckReason[] {
  return reasons
    .map((reason, index) => ({ reason, index }))
    .sort((a, b) => rankReason(a.reason) - rankReason(b.reason) || a.index - b.index)
    .map((entry) => entry.reason);
}

export function evaluateGrantFitCheck(input: GrantFitCheckInput): GrantFitCheckResult {
  const reasons = sortFitCheckReasons(FIT_CHECK_RULE_EVALUATORS.map((fn) => fn(input)));
  const hardBlockers = reasons.filter((r) => r.isHardBlocker && r.status === 'no_go');
  const hardInfo = reasons.filter((r) => r.isHardBlocker && r.status === 'needs_info');
  const softWarn = reasons.filter((r) => !r.isHardBlocker && r.status !== 'pass');
  const keys = reasons
    .filter((r) => r.status === 'needs_info' && r.missingFactKey)
    .map((r) => r.missingFactKey!);
  const missingOrgFacts = Array.from(new Set(keys));

  let decision: GrantFitDecision = 'go';
  let summary = 'All evaluated eligibility requirements are satisfied.';
  if (hardBlockers.length > 0) {
    decision = 'no_go';
    summary = `No-go due to ${hardBlockers.length} hard blocker(s): ${hardBlockers.map((b) => b.headline).join('; ')}.`;
  } else if (hardInfo.length > 0) {
    decision = 'needs_info';
    summary = `Cannot confirm fit yet: ${hardInfo.length} hard check(s) need information (${hardInfo.map((n) => n.headline).join('; ')}).`;
  } else if (softWarn.length > 0) {
    summary = `Hard eligibility checks passed with ${softWarn.length} soft note(s): ${softWarn.map((w) => w.headline).join('; ')}.`;
  }
  return { decision, reasons, hardBlockers, missingOrgFacts, summary };
}

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : null;

function isConfirmedFactRow(row: Record<string, unknown>): boolean {
  if (row.valid_to != null || row.superseded_by != null || row.deleted_at != null) return false;
  const prov = asObj(row.provenance);
  const lvl = row.verification_level;
  if (prov?.review_status === 'needs_confirmation' || lvl === 'unverified') return false;
  if (row.provided_or_inferred === 'inferred' && lvl === 'L0') return false;
  if (
    lvl === 'confirmed' ||
    prov?.review_status === 'confirmed' ||
    row.provided_or_inferred === 'provided'
  )
    return true;
  return typeof lvl === 'string' && /^L[1-4]$/.test(lvl);
}

const unwrapFact = (rawText: unknown, rawStruct: unknown): unknown => {
  const obj = asObj(rawStruct);
  return obj && 'value' in obj ? obj.value : (rawStruct ?? rawText);
};

function parseBoolFact(rawText: unknown, rawStruct: unknown): boolean | null {
  const val = unwrapFact(rawText, rawStruct);
  if (typeof val === 'boolean') return val;
  if (typeof val !== 'string') return null;
  const s = val.trim().toLowerCase();
  if (/^(true|yes|1|confirmed|available|has_audit)$/.test(s)) return true;
  return /^(false|no|0|none|unavailable|no_audit)$/.test(s) ? false : null;
}

function parseNumberFact(rawText: unknown, rawStruct: unknown): number | null {
  const val = unwrapFact(rawText, rawStruct);
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string' || !val.trim()) return null;
  const n = Number(val.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

const AUDIT_KEYS = /^(has_independent_audit|independent_audit|audited_financials)$/;
const MATCH_KEYS = /^(can_meet_match|match_capacity|matching_funds_available)$/;
const BUDGET_KEYS =
  /^(confirmed_operating_budget|operating_budget|annual_operating_budget|annual_budget)$/;

export function extractConfirmedFieldFacts(
  rows: readonly Record<string, unknown>[] | null | undefined,
): ConfirmedOrgFacts {
  const out: ConfirmedOrgFacts = {
    hasIndependentAudit: null,
    auditCitation: null,
    canMeetMatch: null,
    confirmedOperatingBudget: null,
  };
  for (const row of rows ?? []) {
    if (!isConfirmedFactRow(row)) continue;
    const key = typeof row.field_key === 'string' ? row.field_key.trim().toLowerCase() : '';
    const prov = asObj(row.provenance);
    const src = typeof prov?.source === 'string' ? prov.source : null;
    const cite = src
      ? `Confirmed fact (${key}, source: ${src})`
      : `Confirmed organization fact (${key})`;
    if (AUDIT_KEYS.test(key) && out.hasIndependentAudit === null) {
      out.hasIndependentAudit = parseBoolFact(row.value, row.value_structured);
      if (out.hasIndependentAudit !== null) out.auditCitation = cite;
    } else if (MATCH_KEYS.test(key) && out.canMeetMatch === null) {
      out.canMeetMatch = parseBoolFact(row.value, row.value_structured);
    } else if (BUDGET_KEYS.test(key) && out.confirmedOperatingBudget === null) {
      out.confirmedOperatingBudget = parseNumberFact(row.value, row.value_structured);
    }
  }
  return out;
}

export function sumUnrestrictedActiveFunds(
  rows: readonly Record<string, unknown>[] | null | undefined,
): number | null {
  if (!rows || rows.length === 0) return null;
  let total = 0;
  for (const row of rows) {
    if (row.deleted_at != null || row.is_active === false || row.is_agency_fund === true) continue;
    if (row.status != null && row.status !== 'active') continue;
    const noRestr = row.restriction_type == null || row.restriction_type === 'unrestricted';
    const legacy =
      (row.type === 'unrestricted' || row.restriction_type === 'unrestricted') && noRestr;
    const unrestricted =
      row.net_asset_class === 'without_donor_restrictions' ||
      (row.net_asset_class == null && legacy);
    if (!unrestricted) continue;
    const bal = typeof row.balance === 'number' ? row.balance : Number(row.balance);
    if (Number.isFinite(bal)) total += bal;
  }
  return total;
}
