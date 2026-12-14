/**
 * Who may see and mutate which kind of record, for BOTH runtimes: the web app and Phil.
 *
 * Covers both the capability-gated record kinds (`finance`, `donors`, `volunteers`)
 * pinned against `WorkspaceContext` and `public.user_has_capability`, and the full
 * six-domain workspace matrix (`finance`, `donors`, `volunteers`, `grants`,
 * `programs`, `cases`) so case confidentiality, grant award/pipeline access, and
 * program access share one fail-closed source of truth.
 *
 * Rules:
 *   1. Leadership sees and governs every domain: a platform admin, the org owner,
 *      an active `nonprofit_admins` row, or a team role of owner, founder,
 *      executive_director, or admin.
 *   2. Missing, whitespace-only, external, or unrecognized workspace roles fail closed.
 *   3. Volunteers and interns never read or write finance, donor books, grants, or cases;
 *      board members and board chairs never read or write raw case records.
 *   4. A staff tab allowlist (`dashboard_allowed_tabs`, non-null) narrows non-leadership
 *      seats to domains whose tab is on the allowlist.
 *
 * Pure, no imports, no `any`, no em dashes.
 */

export type RecordKind = 'finance' | 'donors' | 'volunteers';

export const RECORD_KINDS: readonly RecordKind[] = ['finance', 'donors', 'volunteers'];

export type GovernedDomain = RecordKind | 'grants' | 'programs' | 'cases';

export const GOVERNED_DOMAINS: readonly GovernedDomain[] = [
  'finance',
  'donors',
  'volunteers',
  'grants',
  'programs',
  'cases',
];

export type DomainAccessVerb = 'read' | 'write';

/** The capability key that admits a non-leadership seat to each capability-gated kind. */
export const RECORD_KIND_CAPABILITY: Readonly<Record<RecordKind, string>> = {
  finance: 'feature:financial_command_center',
  // Donations sit behind the finance capability in the row rules
  // (donations_select_authenticated_norm), so donors share its key.
  donors: 'feature:financial_command_center',
  volunteers: 'feature:volunteer_management',
};

/** Capability key associated with each governed workspace domain. */
export const GOVERNED_DOMAIN_CAPABILITY: Readonly<Record<GovernedDomain, string>> = {
  ...RECORD_KIND_CAPABILITY,
  grants: 'feature:grant_orchestrator',
  programs: 'feature:impact_crm',
  cases: 'feature:impact_crm',
};

/** Team roles that see every kind (user_has_capability's bypass list). */
export const LEADERSHIP_ROLES: readonly string[] = [
  'owner',
  'founder',
  'executive_director',
  'admin',
];

/** Closed set of recognized internal workspace team roles. Unknown roles fail closed. */
export const RECOGNIZED_WORKSPACE_ROLES: readonly string[] = [
  ...LEADERSHIP_ROLES,
  'board_chair',
  'board_member',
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
  'volunteer',
  'intern',
];

const RECOGNIZED_ROLE_SET = new Set(RECOGNIZED_WORKSPACE_ROLES);

const CASE_DOMAIN_ROLES = new Set([
  ...LEADERSHIP_ROLES,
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
]);

const GRANT_READ_DOMAIN_ROLES = new Set([
  ...LEADERSHIP_ROLES,
  'board_chair',
  'board_member',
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
]);

const GRANT_WRITE_DOMAIN_ROLES = new Set([
  ...LEADERSHIP_ROLES,
  'board_chair',
  'director',
  'development_director',
  'program_director',
  'finance',
  'operations',
  'manager',
  'grants_manager',
  'case_manager',
  'supervisor',
]);

const FINANCE_WRITE_DOMAIN_ROLES = new Set([
  ...LEADERSHIP_ROLES,
  'board_chair',
  'director',
  'development_director',
  'program_director',
  'finance',
  'operations',
]);

const PROGRAM_WRITE_DOMAIN_ROLES = new Set([
  ...LEADERSHIP_ROLES,
  'board_chair',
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
]);

/** The workspace tab each kind lives on, for a staff tab allowlist. */
export const RECORD_KIND_TABS: Readonly<Record<RecordKind, readonly string[]>> = {
  finance: ['financials'],
  donors: ['donors'],
  // Volunteers folded into Team on 2026-08-12; stored 'volunteers' grants
  // still admit their holders (workspaceDashboardAllowlist.ts).
  volunteers: ['team', 'volunteers'],
};

/** Workspace tabs admitting each governed domain when a staff tab allowlist is set. */
export const GOVERNED_DOMAIN_TABS: Readonly<Record<GovernedDomain, readonly string[]>> = {
  ...RECORD_KIND_TABS,
  grants: ['grants'],
  programs: ['programs'],
  cases: ['cases', 'programs'],
};

/** What is known about one person's seat in one org, read on the server. */
export interface MembershipFacts {
  /** False when the facts could not be read; everything is then denied. */
  resolved: boolean;
  isPlatformAdmin: boolean;
  isOwner: boolean;
  /** An active nonprofit_admins row. */
  isOrgAdmin: boolean;
  /** The active nonprofit_team row, or null when there is none. */
  team: {
    role: string | null;
    capabilities: readonly string[];
    /** null means no allowlist; an array (even empty) restricts. */
    allowedTabs: readonly string[] | null;
  } | null;
}

export interface RecordAccess {
  allowed: readonly RecordKind[];
  denied: readonly RecordKind[];
  basis: 'leadership' | 'capabilities' | 'no_seat' | 'unresolved';
  role?: string | null;
}

export interface GovernedDomainAccess {
  allowedReads: readonly GovernedDomain[];
  deniedReads: readonly GovernedDomain[];
  allowedWrites: readonly GovernedDomain[];
  deniedWrites: readonly GovernedDomain[];
  basis: RecordAccess['basis'];
  role: string | null;
}

function normalizeRole(role: string | null | undefined): string {
  return (role ?? '').trim().toLowerCase();
}

function split(
  allowed: readonly RecordKind[],
  basis: RecordAccess['basis'],
  role: string | null,
): RecordAccess {
  return {
    allowed,
    denied: RECORD_KINDS.filter((k) => !allowed.includes(k)),
    basis,
    ...(role ? { role } : {}),
  };
}

function splitDomains(
  allowedReads: readonly GovernedDomain[],
  allowedWrites: readonly GovernedDomain[],
  basis: RecordAccess['basis'],
  role: string | null,
): GovernedDomainAccess {
  return {
    allowedReads,
    deniedReads: GOVERNED_DOMAINS.filter((d) => !allowedReads.includes(d)),
    allowedWrites,
    deniedWrites: GOVERNED_DOMAINS.filter((d) => !allowedWrites.includes(d)),
    basis,
    role,
  };
}

export function isLeadershipRole(role: string | null | undefined): boolean {
  const clean = normalizeRole(role);
  return clean.length > 0 && LEADERSHIP_ROLES.includes(clean);
}

export function isRecognizedWorkspaceRole(role: string | null | undefined): boolean {
  const clean = normalizeRole(role);
  return clean.length > 0 && RECOGNIZED_ROLE_SET.has(clean);
}

function tabAllowsDomain(tabs: readonly string[] | null, domain: GovernedDomain): boolean {
  if (tabs === null) return true;
  return GOVERNED_DOMAIN_TABS[domain].some((t) => tabs.includes(t));
}

/** Decide which capability-gated kinds (`finance`, `donors`, `volunteers`) a person may see. Pure. */
export function decideRecordAccess(facts: MembershipFacts): RecordAccess {
  if (!facts.resolved) return split([], 'unresolved', null);
  const rawRole = normalizeRole(facts.team?.role);
  if (facts.isPlatformAdmin || facts.isOwner || facts.isOrgAdmin) {
    const leaderRole = isRecognizedWorkspaceRole(rawRole)
      ? rawRole
      : facts.isOwner
        ? 'owner'
        : 'admin';
    return split(RECORD_KINDS, 'leadership', leaderRole);
  }
  if (!facts.team) return split([], 'no_seat', null);
  if (isLeadershipRole(rawRole)) return split(RECORD_KINDS, 'leadership', rawRole);
  if (!isRecognizedWorkspaceRole(rawRole)) return split([], 'capabilities', null);
  if (rawRole === 'volunteer' || rawRole === 'intern') {
    return split([], 'capabilities', rawRole);
  }
  const caps = facts.team.capabilities;
  const tabs = facts.team.allowedTabs;
  const allowed = RECORD_KINDS.filter((kind) => {
    if (!caps.includes(RECORD_KIND_CAPABILITY[kind])) return false;
    if (tabs === null) return true;
    return RECORD_KIND_TABS[kind].some((t) => tabs.includes(t));
  });
  return split(allowed, 'capabilities', rawRole);
}

/**
 * Decide read and write access across all six governed domains
 * (`finance`, `donors`, `volunteers`, `grants`, `programs`, `cases`). Pure.
 */
export function decideGovernedDomainAccess(facts: MembershipFacts): GovernedDomainAccess {
  if (!facts.resolved) return splitDomains([], [], 'unresolved', null);
  const rawRole = normalizeRole(facts.team?.role);
  if (facts.isPlatformAdmin || facts.isOwner || facts.isOrgAdmin) {
    const leaderRole = isRecognizedWorkspaceRole(rawRole)
      ? rawRole
      : facts.isOwner
        ? 'owner'
        : 'admin';
    return splitDomains(GOVERNED_DOMAINS, GOVERNED_DOMAINS, 'leadership', leaderRole);
  }
  if (!facts.team) return splitDomains([], [], 'no_seat', null);
  if (isLeadershipRole(rawRole)) {
    return splitDomains(GOVERNED_DOMAINS, GOVERNED_DOMAINS, 'leadership', rawRole);
  }
  if (!isRecognizedWorkspaceRole(rawRole)) {
    return splitDomains([], [], 'capabilities', null);
  }

  const base = decideRecordAccess(facts);
  const caps = facts.team.capabilities;
  const tabs = facts.team.allowedTabs;

  const allowedReads: GovernedDomain[] = [...base.allowed];
  if (
    GRANT_READ_DOMAIN_ROLES.has(rawRole) &&
    (rawRole !== 'field_worker' || caps.includes(GOVERNED_DOMAIN_CAPABILITY.grants)) &&
    tabAllowsDomain(tabs, 'grants')
  ) {
    allowedReads.push('grants');
  }
  if (tabAllowsDomain(tabs, 'programs')) {
    allowedReads.push('programs');
  }
  if (CASE_DOMAIN_ROLES.has(rawRole) && tabAllowsDomain(tabs, 'cases')) {
    allowedReads.push('cases');
  }

  const allowedWrites: GovernedDomain[] = [];
  if (base.allowed.includes('finance') && FINANCE_WRITE_DOMAIN_ROLES.has(rawRole)) {
    allowedWrites.push('finance');
  }
  if (base.allowed.includes('donors') && FINANCE_WRITE_DOMAIN_ROLES.has(rawRole)) {
    allowedWrites.push('donors');
  }
  if (base.allowed.includes('volunteers') && PROGRAM_WRITE_DOMAIN_ROLES.has(rawRole)) {
    allowedWrites.push('volunteers');
  }
  if (
    allowedReads.includes('grants') &&
    GRANT_WRITE_DOMAIN_ROLES.has(rawRole) &&
    caps.includes(GOVERNED_DOMAIN_CAPABILITY.grants)
  ) {
    allowedWrites.push('grants');
  }
  if (allowedReads.includes('programs') && PROGRAM_WRITE_DOMAIN_ROLES.has(rawRole)) {
    allowedWrites.push('programs');
  }
  if (allowedReads.includes('cases') && CASE_DOMAIN_ROLES.has(rawRole)) {
    allowedWrites.push('cases');
  }

  return splitDomains(allowedReads, allowedWrites, 'capabilities', rawRole);
}

export function canAccessGovernedDomain(
  input: MembershipFacts | GovernedDomainAccess,
  domain: GovernedDomain,
  verb: DomainAccessVerb = 'read',
): boolean {
  const access = 'allowedReads' in input ? input : decideGovernedDomainAccess(input);
  return verb === 'write'
    ? access.allowedWrites.includes(domain)
    : access.allowedReads.includes(domain);
}

export function canSeeKind(access: RecordAccess, kind: RecordKind): boolean {
  return access.allowed.includes(kind);
}

/** Leadership access, for callers that do not act for a person (tests, admin tools). */
export const FULL_RECORD_ACCESS: RecordAccess = split(RECORD_KINDS, 'leadership', 'owner');

/** How each kind is named when a person is told they cannot see it. */
export const RECORD_KIND_LABEL: Readonly<Record<RecordKind, string>> = {
  finance: 'finances',
  donors: 'donors and gifts',
  volunteers: 'volunteers',
};

export const GOVERNED_DOMAIN_LABEL: Readonly<Record<GovernedDomain, string>> = {
  ...RECORD_KIND_LABEL,
  grants: 'grants and awards',
  programs: 'programs',
  cases: 'cases and client notes',
};
