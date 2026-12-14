/**
 * Who may read case, finance, donor, grant, and program records, and which
 * org-knowledge chunks may ride along.
 *
 * Case notes are confidential even inside the organization that holds them.
 * A volunteer, intern, donor, board member, board chair, external caller, or
 * unrecognized role never reads them, including notes in their own org. Staff
 * and admins do, still only inside the org their seat belongs to. Volunteers,
 * interns, donors, and unrecognized roles are also denied internal grant
 * pipeline/award financials and writes. The channel the request arrived on does
 * not change the answer: web, iMessage, SMS, WhatsApp, and the API share this
 * module.
 *
 * Pure. No imports from src/ or from Edge. No `any`, no em dashes.
 */

import { isLeadershipRole } from './recordAccess.ts';

export const CASE_DENIED_ROLES: readonly string[] = [
  'volunteer',
  'intern',
  'donor',
  'board_member',
  'board_chair',
  'foundation_representative',
  'govt_official',
];

/** Roles denied internal org finance, donor-book, and grant records. */
export const FINANCE_DENIED_ROLES: readonly string[] = [
  'volunteer',
  'intern',
  'donor',
  'foundation_representative',
  'govt_official',
];

export const GRANT_DENIED_ROLES: readonly string[] = FINANCE_DENIED_ROLES;

/** Closed allowlist of workspace roles permitted to read case rows and case notes. */
export const CASE_ALLOWED_ROLES: readonly string[] = [
  'owner',
  'founder',
  'executive_director',
  'admin',
  'director',
  'development_director',
  'program_director',
  'finance',
  'operations',
  'manager',
  'grants_manager',
  'case_manager',
  'supervisor',
  'staff',
  'member',
  'field_worker',
  'caseworker',
  'program_coordinator',
];

/** Closed allowlist of workspace roles eligible for finance and donor-book reads when seat allows. */
export const FINANCE_ALLOWED_ROLES: readonly string[] = [
  ...CASE_ALLOWED_ROLES,
  'board_chair',
  'board_member',
];

/** Closed allowlist of workspace roles eligible to read internal grant records. */
export const GRANT_READ_ALLOWED_ROLES: readonly string[] = FINANCE_ALLOWED_ROLES;

/** Closed allowlist of workspace roles eligible to stage/write grant applications or awards. */
export const GRANT_WRITE_ALLOWED_ROLES: readonly string[] = [
  'owner',
  'founder',
  'executive_director',
  'board_chair',
  'admin',
  'director',
  'development_director',
  'program_director',
  'finance',
  'operations',
  'manager',
  'grants_manager',
  'case_manager',
  'supervisor',
];

/** Closed allowlist of workspace roles eligible to read workspace program records. */
export const PROGRAM_READ_ALLOWED_ROLES: readonly string[] = [
  ...FINANCE_ALLOWED_ROLES,
  'volunteer',
  'intern',
];

export const CASE_CHUNK_KINDS: readonly string[] = [
  'case',
  'case_note',
  'case_notes',
  'person',
  'people',
  'household',
  'households',
  'case_referral',
  'case_referrals',
];

export const CASE_SOURCE_TABLES: readonly string[] = [
  'case_notes',
  'case_referrals',
  'case_messages',
  'case_checklist_items',
  'people',
  'households',
  'household_members',
  'program_enrollments',
  'eligibility_receipts',
  'assistance_requests',
  'document_requests',
  'service_events',
];

export const FINANCE_CHUNK_KINDS: readonly string[] = ['financial_summary', 'financial'];

export const DONOR_CHUNK_KINDS: readonly string[] = ['donor_summary', 'transactions'];

export const GRANT_CHUNK_KINDS: readonly string[] = [
  'grant',
  'grants',
  'grant_application',
  'grant_award',
];

export type SensitiveResource = 'case' | 'case_note' | 'finance' | 'donor' | 'grant' | 'program';

export type AccessChannel = 'web' | 'imessage' | 'sms' | 'whatsapp' | 'api';

export interface CaseAccessInput {
  role?: string | null;
  /** `leadership` is an org admin or owner even when the team row has no role. */
  basis?: string | null;
  callerScope?: string | null;
  denied?: readonly string[];
  capabilities?: readonly string[] | null;
}

const CASE_ALLOWED = new Set(CASE_ALLOWED_ROLES);
const FINANCE_ALLOWED = new Set(FINANCE_ALLOWED_ROLES);
const GRANT_READ_ALLOWED = new Set(GRANT_READ_ALLOWED_ROLES);
const GRANT_WRITE_ALLOWED = new Set(GRANT_WRITE_ALLOWED_ROLES);
const PROGRAM_READ_ALLOWED = new Set(PROGRAM_READ_ALLOWED_ROLES);
const CASE_KINDS = new Set(CASE_CHUNK_KINDS);
const CASE_TABLES = new Set(CASE_SOURCE_TABLES);
const FINANCE_KINDS = new Set(FINANCE_CHUNK_KINDS);
const DONOR_KINDS = new Set(DONOR_CHUNK_KINDS);
const GRANT_KINDS = new Set(GRANT_CHUNK_KINDS);

function roleOf(input: CaseAccessInput): string {
  return (input.role ?? '').trim().toLowerCase();
}

function unresolvedOrSeatless(input: CaseAccessInput): boolean {
  return input.basis === 'no_seat' || input.basis === 'unresolved';
}

function hasLeadershipBypass(input: CaseAccessInput): boolean {
  if (unresolvedOrSeatless(input)) return false;
  return input.basis === 'leadership' || isLeadershipRole(input.role);
}

/** Read seat fields off a record-access object without requiring its full type. */
export function caseAccessFrom(
  value: unknown,
  callerScope?: string | null,
): CaseAccessInput | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as {
    role?: unknown;
    basis?: unknown;
    callerScope?: unknown;
    denied?: unknown;
    capabilities?: unknown;
  };
  const denied = Array.isArray(row.denied)
    ? row.denied.filter((item): item is string => typeof item === 'string')
    : [];
  const capabilities = Array.isArray(row.capabilities)
    ? row.capabilities.filter((item): item is string => typeof item === 'string')
    : null;
  return {
    role: typeof row.role === 'string' ? row.role : null,
    basis: typeof row.basis === 'string' ? row.basis : null,
    callerScope: typeof row.callerScope === 'string' ? row.callerScope : (callerScope ?? null),
    denied,
    capabilities,
  };
}

function externalScope(input: CaseAccessInput): boolean {
  const scope = (input.callerScope ?? '').trim().toLowerCase();
  return scope === 'donor_portal' || scope === 'public';
}

/**
 * True when this seat may read case rows and case notes in its own org.
 * Missing or unrecognized roles fail closed, except a proven leadership basis.
 */
export function mayReadCaseRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  return role.length > 0 && CASE_ALLOWED.has(role);
}

/**
 * True when this seat may read the org finance book.
 * Board seats keep fiduciary rollups; volunteers, interns, donors, and unknown roles fail closed.
 */
export function mayReadFinanceRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  if (!role || !FINANCE_ALLOWED.has(role)) return false;
  if (input.denied?.includes('finance')) return false;
  return true;
}

/** Same door as finance for the org donor book. Board rollups stay; volunteers and unknown fail closed. */
export function mayReadDonorRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  if (!role || !FINANCE_ALLOWED.has(role)) return false;
  if (input.denied?.includes('donors')) return false;
  return true;
}

/**
 * True when this seat may read internal grant pipeline, obligation, and award records.
 * Volunteers, interns, donors, field workers without grant capability, and unknown roles fail closed.
 */
export function mayReadGrantRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  if (!role || !GRANT_READ_ALLOWED.has(role)) return false;
  if (input.denied?.includes('grants')) return false;
  if (
    role === 'field_worker' &&
    Array.isArray(input.capabilities) &&
    !input.capabilities.includes('feature:grant_orchestrator')
  ) {
    return false;
  }
  return true;
}

/**
 * True when this seat may stage or mutate grant applications, financials, or awards.
 * Volunteers, interns, donors, board members, tier-4 staff, and unknown roles fail closed.
 */
export function mayWriteGrantRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  if (!role || !GRANT_WRITE_ALLOWED.has(role)) return false;
  if (input.denied?.includes('grants')) return false;
  return true;
}

/**
 * True when this seat may read internal workspace program records.
 * External scopes, donors, and unrecognized roles fail closed.
 */
export function mayReadProgramRecords(input: CaseAccessInput): boolean {
  if (externalScope(input) || unresolvedOrSeatless(input)) return false;
  if (hasLeadershipBypass(input)) return true;
  const role = roleOf(input);
  if (!role || !PROGRAM_READ_ALLOWED.has(role)) return false;
  if (input.denied?.includes('programs')) return false;
  return true;
}

/**
 * One answer for a role, a resource, and a channel. The channel is recorded
 * so tests can verify parity across web, iMessage, SMS, WhatsApp, and API.
 */
export function mayReadResource(
  input: CaseAccessInput & { resource: SensitiveResource; channel: AccessChannel },
): boolean {
  void input.channel;
  if (input.resource === 'case' || input.resource === 'case_note') return mayReadCaseRecords(input);
  if (input.resource === 'finance') return mayReadFinanceRecords(input);
  if (input.resource === 'donor') return mayReadDonorRecords(input);
  if (input.resource === 'grant') return mayReadGrantRecords(input);
  return mayReadProgramRecords(input);
}

/** Cross-tenant reads are refused before the role rule runs. */
export function mayReadOrgResource(
  input: CaseAccessInput & {
    resource: SensitiveResource;
    channel: AccessChannel;
    actorOrgId: string;
    rowOrgId: string;
  },
): boolean {
  if (!input.actorOrgId || input.actorOrgId !== input.rowOrgId) return false;
  return mayReadResource(input);
}

/**
 * Whether one org-knowledge chunk may be shown to this seat.
 * Case kinds and case tables never leave the index path: case notes are read
 * from their tables under RLS, not from embeddings. With no seat facts, finance
 * and donor chunks stay (tests and offline evals); case chunks still do not.
 */
export function orgChunkVisible(
  sourceKind: string,
  access: CaseAccessInput | null | undefined,
  sourceTable?: string | null,
): boolean {
  const kind = sourceKind.trim().toLowerCase();
  const table = (sourceTable ?? '').trim().toLowerCase();
  if (CASE_KINDS.has(kind) || CASE_TABLES.has(table)) return false;
  if (!access) return true;
  if (externalScope(access) || unresolvedOrSeatless(access)) return false;
  if (!hasLeadershipBypass(access) && !PROGRAM_READ_ALLOWED.has(roleOf(access))) return false;
  if (FINANCE_KINDS.has(kind) && !mayReadFinanceRecords(access)) return false;
  if (DONOR_KINDS.has(kind) && !mayReadDonorRecords(access)) return false;
  if (GRANT_KINDS.has(kind) && !mayReadGrantRecords(access)) return false;
  return true;
}

/** True when the indexer must refuse this source. Case records are never embedded. */
export function isForbiddenIndexTarget(sourceKind: string, sourceTable: string): boolean {
  const kind = sourceKind.trim().toLowerCase();
  const table = sourceTable.trim().toLowerCase();
  return CASE_KINDS.has(kind) || CASE_TABLES.has(table);
}
