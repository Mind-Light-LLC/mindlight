/**
 * Pure view-model builders, privacy sanitizers, confidential-case filters, and token hashing
 * for the Four Rooms Verification Eligibility Grid (D-2026-11-17b, planned_surfaces.verification).
 */
import * as W from '@features/widgets';
import {
  VERIFICATION_PRIVACY_CONTRACT,
  VERIFICATION_SOURCE_CONNECTORS,
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type AssuranceTier,
  type AssuranceTierShares,
  type EmergencyExceptionsSummary,
  type IncomeBasis,
  type ProgramIncomeLimit,
  type VerificationOverview,
  type VerificationSource,
} from '@api/domains/eligibilityVerification';

export const VERIFICATION_TEAL_ACCENT = '#0f766e';
export const SOURCES_FRESHNESS_LABEL = 'Sources checked freshness';
export const WAITING_FOR_APPROVAL_COPY = 'Nothing counts until a named person approves';
export const EMERGENCY_EXCEPTION_COPY = 'Proof due in 14 days or a supervisor signs';
export const NO_WALLET_CONFIDENTIAL_COPY = 'Confidential households never get a Wallet pass';

export const QUEUE_MAX_ROWS = 4;
export const ASSURANCE_TIERS_MAX_ROWS = 3;
export const PROGRAM_RULE_PACKS_MAX_ROWS = 4;
export const EMERGENCY_EXCEPTIONS_MAX_ROWS = 3;
export const SOURCES_MAX_ROWS = 3;

export const WHAT_WE_KEEP_LISTS = {
  rule: VERIFICATION_PRIVACY_CONTRACT.incomeRecordRule,
  kept: ['income band', 'household size', 'source', 'date', 'receipt hash', 'approver'],
  neverKept: ['bank login or account numbers', 'statements and transactions', 'employer details'],
} as const;

export const S1 = W.cardSize(1, 1);
export const S2X1 = W.cardSize(2, 1);
export const S2X2 = W.cardSize(2, 2);
const S4X2 = W.cardSize(4, 2);

export function eligibilityCard(
  key: string,
  title: string,
  presets: readonly W.CardSize[],
  defaultSize: W.CardSize,
): W.CardDefinition {
  return W.defineCard({
    key,
    title,
    page: 'verification',
    group: 'programs',
    hasSummaryFace: true,
    size: { min: S1, max: S4X2, presets, defaultSize },
  });
}

const PROHIBITED_COPY_RE =
  /\$[\d,]+(?:\.\d{1,2})?|\b(?:routing|acct|accounts?|ssn|logins?|passwords?|statements?|transactions?|employers?|paychecks?|salary|wages)\b|\b\d{6,}\b/gi;

export function sanitizeVerificationText(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw ?? '')
    .replace(PROHIBITED_COPY_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

const SOURCE_LABELS: Record<VerificationSource, string> = {
  bank: 'Bank deposits',
  payroll: 'Payroll deposits',
  irs_transcript: 'IRS transcript',
  document: 'Documents',
  self_attestation: 'Self-attested',
};

export const formatSourceLabel = (source: VerificationSource): string => SOURCE_LABELS[source];

export function formatIncomeBandSummary(params: {
  incomeBand: string;
  incomeBasis: IncomeBasis;
  incomePercent: number | null;
  householdSize: number;
}): string {
  const basisLabel = params.incomeBasis === 'fpl' ? 'FPL' : 'AMI';
  const pctPart =
    params.incomePercent !== null && Number.isFinite(params.incomePercent)
      ? `${Math.round(params.incomePercent)}% ${basisLabel}`
      : null;
  const safeBand = sanitizeVerificationText(params.incomeBand, `Band (${basisLabel})`);
  const bandText =
    pctPart && !safeBand.toUpperCase().includes(pctPart.toUpperCase())
      ? `${pctPart} (${safeBand})`
      : (pctPart ?? safeBand);
  return `${bandText} · HH ${Math.max(1, Math.round(params.householdSize))}`;
}

export function filterConfidentialOverview(
  overview: VerificationOverview,
  assignedHouseholdIds: readonly string[] = [],
  now: Date = new Date(),
): VerificationOverview {
  const assigned = new Set(assignedHouseholdIds.map((id) => id.trim()).filter(Boolean));
  const restrictedIds = new Set<string>();
  for (const hh of overview.households) if (hh.restricted) restrictedIds.add(hh.id);
  for (const r of overview.receipts) if (r.householdRestricted) restrictedIds.add(r.householdId);
  for (const p of overview.passes) if (p.householdRestricted) restrictedIds.add(p.householdId);

  const canSee = (hhId: string | null): boolean =>
    !hhId || !restrictedIds.has(hhId) || assigned.has(hhId);

  const households = overview.households.filter((h) => canSee(h.id));
  const receipts = overview.receipts.filter((r) => canSee(r.householdId));
  const passes = overview.passes.filter(
    (p) => !p.householdRestricted && !restrictedIds.has(p.householdId) && canSee(p.householdId),
  );
  const consents = overview.consents.filter((c) => canSee(c.householdId));
  const documentRequests = overview.documentRequests.filter((d) => canSee(d.householdId));

  return {
    receipts,
    passes,
    consents,
    incomeLimits: overview.incomeLimits,
    documentRequests,
    households,
    queue: computeVerificationQueueSummary(receipts, documentRequests, now),
    assuranceTiers: computeAssuranceTierShares(receipts, now),
    expiringProofs: computeExpiringProofs(receipts, documentRequests, now),
    emergencyExceptions: computeEmergencyExceptions(receipts, households, now),
    walletPasses: computeWalletPassCounts(passes, households, consents, now),
  };
}

export interface VerificationQueueRow {
  id: string;
  kind: 'receipt' | 'request';
  householdId: string | null;
  personId: string | null;
  name: string;
  sourceAndBand: string;
  tier: AssuranceTier;
  tierLabel: `Tier ${AssuranceTier}`;
  action: 'Approve' | 'Review' | 'Resend';
  createdBy: string | null;
}

export function buildVerificationQueueRows(overview: VerificationOverview) {
  const hhById = new Map(overview.households.map((h) => [h.id, h]));
  const allRows: VerificationQueueRow[] = [];

  for (const r of overview.receipts) {
    if (r.status !== 'pending') continue;
    const hh = hhById.get(r.householdId);
    allRows.push({
      id: r.id,
      kind: 'receipt',
      householdId: r.householdId,
      personId: r.applicantPersonId ?? hh?.headPersonId ?? null,
      name: sanitizeVerificationText(r.householdName ?? hh?.displayName, 'Household'),
      sourceAndBand: `${formatSourceLabel(r.source)} · ${formatIncomeBandSummary(r)}`,
      tier: r.assuranceTier,
      tierLabel: `Tier ${r.assuranceTier}`,
      action: 'Approve',
      createdBy: r.createdBy,
    });
  }

  for (const d of overview.documentRequests) {
    if (d.status !== 'received' && d.status !== 'requested') continue;
    const hh = d.householdId ? hhById.get(d.householdId) : undefined;
    const stageText = d.status === 'received' ? 'Documents uploaded' : 'Verification link sent';
    allRows.push({
      id: d.id,
      kind: 'request',
      householdId: d.householdId,
      personId: d.personId,
      name: sanitizeVerificationText(hh?.displayName, 'Resident household'),
      sourceAndBand: `${stageText} · Pending income band · HH ${Math.max(1, hh?.declaredSize ?? 1)}`,
      tier: 2,
      tierLabel: 'Tier 2',
      action: d.status === 'received' ? 'Review' : 'Resend',
      createdBy: d.requestedBy,
    });
  }

  const rows = allRows.slice(0, QUEUE_MAX_ROWS);
  return { rows, allRows, extraCount: Math.max(0, allRows.length - rows.length) };
}

export function buildAssuranceTierRows(tiers: AssuranceTierShares) {
  return (
    [
      ['Tier 1 (source)', `${tiers.tier1Source}%`],
      ['Tier 2 (documents)', `${tiers.tier2Documents}%`],
      ['Tier 3 (self-attested)', `${tiers.tier3SelfAttested}%`],
    ] as const
  ).slice(0, ASSURANCE_TIERS_MAX_ROWS);
}

export function buildProgramRulePackRows(limits: readonly ProgramIncomeLimit[]) {
  const mapped = limits.map((limit): readonly [string, string, string] => [
    sanitizeVerificationText(limit.programName, 'Program rule'),
    `<=${Math.round(limit.maxPercent)}% ${limit.incomeBasis === 'fpl' ? 'FPL' : 'AMI'}`,
    `${limit.proofValidDays} days`,
  ]);
  const rows = mapped.slice(0, PROGRAM_RULE_PACKS_MAX_ROWS);
  return { rows, extraCount: Math.max(0, mapped.length - rows.length) };
}

export function buildEmergencyExceptionRows(exceptions: EmergencyExceptionsSummary) {
  const mapped = exceptions.items.map((item): readonly [string, string, string] => [
    sanitizeVerificationText(item.householdName, 'Household'),
    item.signingSupervisorId ? 'Supervisor signed' : `Placed ${item.placedAt.slice(0, 10)}`,
    item.overdue ? '0d left (overdue)' : `${item.daysLeft}d left`,
  ]);
  const rows = mapped.slice(0, EMERGENCY_EXCEPTIONS_MAX_ROWS);
  return { rows, extraCount: Math.max(0, mapped.length - rows.length) };
}

export function buildSourceConnectorRows(
  connectors: ReadonlyArray<{ id: string; status: string }> = VERIFICATION_SOURCE_CONNECTORS,
): readonly (readonly [string, 'Connected' | 'Not connected'])[] {
  const byId = new Map(connectors.map((c) => [c.id, c.status]));
  const bank: 'Connected' | 'Not connected' =
    byId.get('bank_and_payroll') === 'connected' ? 'Connected' : 'Not connected';
  return (
    [
      ['Bank and payroll deposits', bank],
      ['IRS transcript with Form 8821 consent', 'Not connected'],
      ['Utility account', 'Not connected'],
    ] as const
  ).slice(0, SOURCES_MAX_ROWS);
}

export async function sha256HexDigest(rawToken: string): Promise<string> {
  const bytes = new TextEncoder().encode(rawToken);
  if (globalThis.crypto?.subtle) {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (const byte of bytes) {
    h1 = Math.imul(h1 ^ byte, 2654435761);
    h2 = Math.imul(h2 ^ byte, 1597334677);
  }
  return Array.from({ length: 8 }, (_, idx) =>
    ((h1 ^ Math.imul(h2, idx + 1)) >>> 0).toString(16).padStart(8, '0'),
  ).join('');
}
