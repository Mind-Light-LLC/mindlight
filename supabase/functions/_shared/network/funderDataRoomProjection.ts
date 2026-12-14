/**
 * Reusable 3-Tier Shared Funder Data Room Projection Engine + Trust Gate.
 *
 * Pure, self-contained Deno module with zero external runtime dependencies.
 * Enforces Dishant's Trust & Anti-Spam Gate and a hard confidentiality
 * boundary that prevents restricted people records, survivor/client PII,
 * individual donor details, and internal staff notes from leaking into any tier.
 */

export type DataRoomTier = 'public_profile' | 'standard_room' | 'grant_addon';
export type VerificationTier = 'unverified' | 'email_only' | 'verified_ein_domain';
export type AccessGrantStatus = 'none' | 'pending' | 'approved' | 'revoked' | 'denied';

export interface FunderDataRoomConfig {
  publicProfileEnabled: boolean;
  standardRoomEnabled: boolean;
  autoApproveVerifiedFunders: boolean;
}

export interface DataRoomRequesterContext {
  requesterOrgId?: string | null;
  verificationTier: VerificationTier;
  accessGrantStatus?: AccessGrantStatus | null;
  activeApprovedGrantIds?: readonly string[];
}

export interface EvaluateDataRoomAccessInput {
  requestedTier: DataRoomTier;
  roomConfig: FunderDataRoomConfig;
  requester: DataRoomRequesterContext;
  requestedGrantId?: string | null;
}

export type DataRoomAccessReasonCode =
  | 'allowed_public_profile'
  | 'allowed_approved_grant'
  | 'allowed_auto_approved_verified_funder'
  | 'allowed_active_grant_addon'
  | 'denied_public_profile_disabled'
  | 'denied_standard_room_disabled'
  | 'denied_requester_unverified'
  | 'denied_access_revoked'
  | 'denied_access_denied'
  | 'denied_approval_required'
  | 'denied_missing_grant_id'
  | 'denied_inactive_grant_link';

export interface DataRoomAccessDecision {
  allowed: boolean;
  grantedTier: DataRoomTier | null;
  reasonCode: DataRoomAccessReasonCode;
  reason: string;
}

interface ConfidentialNotesFields {
  internalNotes?: string | null;
  staffNotes?: string | null;
  privateNotes?: string | null;
}

export interface RawGovernedOrg extends ConfidentialNotesFields {
  id: string;
  name: string;
  ein?: string | null;
  city?: string | null;
  state?: string | null;
  nteeCode?: string | null;
  mission?: string | null;
  website?: string | null;
  verificationTier?: VerificationTier | null;
}

export interface RawGovernedProgram extends ConfidentialNotesFields {
  id: string;
  name: string;
  category?: string | null;
  summary?: string | null;
  serviceArea?: string | null;
  status?: string | null;
  annualServedCount?: number | null;
  clients?: readonly unknown[];
  survivors?: readonly unknown[];
  beneficiaries?: readonly unknown[];
}

export interface RawGovernedFinance extends ConfidentialNotesFields {
  fiscalYear: number;
  totalRevenueCents: number;
  totalExpensesCents: number;
  programExpenseRatio?: number | null;
  cashReservesMonths?: number | null;
  auditStatus?: string | null;
  form990FiledYear?: number | null;
  topFundingCategories?: readonly {
    category: string;
    amountCents: number;
    percentage?: number | null;
  }[];
  individualDonors?: readonly unknown[];
  donors?: readonly unknown[];
}

export interface RawGovernedObligation extends ConfidentialNotesFields {
  id: string;
  title: string;
  category?: string | null;
  status: string;
  dueDate?: string | null;
  verifiedAt?: string | null;
}

export interface RawGovernedGrant extends ConfidentialNotesFields {
  id: string;
  funderName: string;
  grantTitle: string;
  awardAmountCents: number;
  status: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  deliverables?: readonly (ConfidentialNotesFields & {
    id: string;
    title: string;
    dueDate?: string | null;
    status: string;
  })[];
  budgetLines?: readonly (ConfidentialNotesFields & {
    category: string;
    allocatedCents: number;
    spentCents?: number | null;
  })[];
  reportingSchedule?: readonly string[];
  donorContacts?: readonly unknown[];
}

export interface GovernedOrgRecord {
  org: RawGovernedOrg;
  programs?: readonly RawGovernedProgram[];
  finance?: RawGovernedFinance | null;
  obligations?: readonly RawGovernedObligation[];
  grants?: readonly RawGovernedGrant[];
  people?: Record<string, readonly unknown[] | undefined>;
  donors?: readonly unknown[];
  individualDonors?: readonly unknown[];
  internalNotes?: readonly unknown[];
  staffNotes?: readonly unknown[];
}

export type ProjectedFunderDataRoom = ReturnType<typeof projectFunderDataRoom>;

const CONFIDENTIALITY_NOTICE =
  'Aggregate organizational records only. Restricted people records, survivor/client PII, individual donor details, and internal staff notes are stripped.';
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g;
const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/g;
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(
  'restricted,people,survivor,survivors,client,clients,beneficiary,beneficiaries,donor,donors,individualdonors,donorcontacts,internalnotes,staffnotes,privatenotes,casenotes,ssn,email,phone,homeaddress,streetaddress'.split(
    ',',
  ),
);

const finiteOrNull = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const trimOrNull = (v: string | null | undefined): string | null => {
  const t = v?.trim() ?? '';
  return t.length > 0 ? t : null;
};
const allow = (
  grantedTier: DataRoomTier,
  reasonCode: DataRoomAccessReasonCode,
  reason: string,
): DataRoomAccessDecision => ({ allowed: true, grantedTier, reasonCode, reason });
const deny = (reasonCode: DataRoomAccessReasonCode, reason: string): DataRoomAccessDecision => ({
  allowed: false,
  grantedTier: null,
  reasonCode,
  reason,
});

/** Scrubs accidental PII (emails, phone numbers, SSNs) from free-text fields. */
export function scrubConfidentialText(value: string | null | undefined): string | null {
  const trimmed = trimOrNull(value);
  if (!trimmed) return null;
  return trimmed
    .replace(EMAIL_PATTERN, '[REDACTED]')
    .replace(SSN_PATTERN, '[REDACTED]')
    .replace(PHONE_PATTERN, '[REDACTED]');
}
const scrubRequired = (value: string): string => scrubConfidentialText(value) ?? '';

function evaluateStandardRoomGate(
  roomConfig: FunderDataRoomConfig,
  requester: DataRoomRequesterContext,
): DataRoomAccessDecision {
  if (!roomConfig.standardRoomEnabled) {
    return deny('denied_standard_room_disabled', 'Standard Funder Data Room sharing is disabled.');
  }
  if (requester.verificationTier !== 'verified_ein_domain') {
    return deny(
      'denied_requester_unverified',
      'Standard Funder Data Room access requires a verified EIN and domain account.',
    );
  }
  const status: AccessGrantStatus = requester.accessGrantStatus ?? 'none';
  if (status === 'revoked') {
    return deny('denied_access_revoked', 'Data room access has been revoked by the nonprofit.');
  }
  if (status === 'denied') {
    return deny('denied_access_denied', 'Data room access request was denied by the nonprofit.');
  }
  if (status === 'approved') {
    return allow('standard_room', 'allowed_approved_grant', 'Verified requester is approved.');
  }
  if (roomConfig.autoApproveVerifiedFunders) {
    return allow(
      'standard_room',
      'allowed_auto_approved_verified_funder',
      'Verified EIN/domain funder auto-approved under organization room policy.',
    );
  }
  return deny(
    'denied_approval_required',
    'Nonprofit approval is required before accessing the Standard Funder Data Room.',
  );
}

/** Evaluates whether a requester may access a requested Funder Data Room tier. */
export function evaluateDataRoomAccess(input: EvaluateDataRoomAccessInput): DataRoomAccessDecision {
  const { requestedTier, roomConfig, requester, requestedGrantId } = input;
  if (requestedTier === 'public_profile') {
    return roomConfig.publicProfileEnabled
      ? allow('public_profile', 'allowed_public_profile', 'Tier 1 public profile is open.')
      : deny('denied_public_profile_disabled', 'Public profile is disabled for this organization.');
  }
  const tier2 = evaluateStandardRoomGate(roomConfig, requester);
  if (!tier2.allowed || requestedTier === 'standard_room') return tier2;
  const grantId = trimOrNull(requestedGrantId);
  if (!grantId) {
    return deny('denied_missing_grant_id', 'Tier 3 grant add-on requires a specific grantId.');
  }
  if (!(requester.activeApprovedGrantIds ?? []).includes(grantId)) {
    return deny(
      'denied_inactive_grant_link',
      'Requester does not have an active approved grant link for the requested grantId.',
    );
  }
  return allow(
    'grant_addon',
    'allowed_active_grant_addon',
    'Verified requester holds Tier 2 access and an active approved grant link.',
  );
}

function assertNoForbiddenKeys(value: unknown, path = 'root'): void {
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) assertNoForbiddenKeys(value[i], `${path}[${i}]`);
    return;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      throw new Error(`Confidential key "${key}" detected in projection at ${path}`);
    }
    assertNoForbiddenKeys(nested, `${path}.${key}`);
  }
}

function projectGrantAddon(
  grants: readonly RawGovernedGrant[] | undefined,
  activeGrantId: string | null | undefined,
) {
  const targetId = trimOrNull(activeGrantId);
  const m = targetId ? grants?.find((g) => g.id === targetId) : undefined;
  if (!m) return null;
  return {
    grantId: m.id,
    funderName: scrubRequired(m.funderName),
    grantTitle: scrubRequired(m.grantTitle),
    awardAmountCents: m.awardAmountCents,
    status: scrubRequired(m.status),
    periodStart: trimOrNull(m.periodStart),
    periodEnd: trimOrNull(m.periodEnd),
    deliverables: (m.deliverables ?? []).map((d) => ({
      id: d.id,
      title: scrubRequired(d.title),
      dueDate: trimOrNull(d.dueDate),
      status: scrubRequired(d.status),
    })),
    budgetLines: (m.budgetLines ?? []).map((b) => ({
      category: scrubRequired(b.category),
      allocatedCents: b.allocatedCents,
      spentCents: finiteOrNull(b.spentCents),
    })),
    reportingSchedule: (m.reportingSchedule ?? []).map(scrubRequired).filter((s) => s.length > 0),
  };
}

/** Projects a governed nonprofit record into a Funder Data Room while stripping confidential data. */
export function projectFunderDataRoom(
  record: GovernedOrgRecord,
  tier: DataRoomTier,
  activeGrantId?: string | null,
) {
  const includeStandard = tier === 'standard_room' || tier === 'grant_addon';
  const rawFin = includeStandard ? record.finance : null;
  const projected = {
    tier,
    org: {
      id: record.org.id,
      name: scrubRequired(record.org.name),
      ein: trimOrNull(record.org.ein),
      city: scrubConfidentialText(record.org.city),
      state: scrubConfidentialText(record.org.state),
      nteeCode: trimOrNull(record.org.nteeCode),
      mission: scrubConfidentialText(record.org.mission),
      website: trimOrNull(record.org.website),
      verificationTier: record.org.verificationTier ?? 'unverified',
    },
    programs: (record.programs ?? []).map((p) => ({
      id: p.id,
      name: scrubRequired(p.name),
      category: scrubConfidentialText(p.category),
      summary: scrubConfidentialText(p.summary),
      serviceArea: scrubConfidentialText(p.serviceArea),
      status: scrubConfidentialText(p.status),
      annualServedCount: finiteOrNull(p.annualServedCount),
    })),
    finance: rawFin
      ? {
          fiscalYear: rawFin.fiscalYear,
          totalRevenueCents: rawFin.totalRevenueCents,
          totalExpensesCents: rawFin.totalExpensesCents,
          programExpenseRatio: finiteOrNull(rawFin.programExpenseRatio),
          cashReservesMonths: finiteOrNull(rawFin.cashReservesMonths),
          auditStatus: scrubConfidentialText(rawFin.auditStatus),
          form990FiledYear: finiteOrNull(rawFin.form990FiledYear),
          topFundingCategories: (rawFin.topFundingCategories ?? []).map((c) => ({
            category: scrubRequired(c.category),
            amountCents: c.amountCents,
            percentage: finiteOrNull(c.percentage),
          })),
        }
      : null,
    obligations: includeStandard
      ? (record.obligations ?? []).map((o) => ({
          id: o.id,
          title: scrubRequired(o.title),
          category: scrubConfidentialText(o.category),
          status: scrubRequired(o.status),
          dueDate: trimOrNull(o.dueDate),
          verifiedAt: trimOrNull(o.verifiedAt),
        }))
      : [],
    grantAddon: tier === 'grant_addon' ? projectGrantAddon(record.grants, activeGrantId) : null,
    confidentialityNotice: CONFIDENTIALITY_NOTICE,
  };
  assertNoForbiddenKeys(projected);
  return projected;
}
