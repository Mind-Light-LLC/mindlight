/**
 * Least-privilege runtime read guard for the external `mcp` server.
 *
 * `allowlist.ts` shapes the tool menu; this module enforces principal standing
 * immediately before `invokeWithRollingEgressBudget` runs any read capability
 * in `handler.ts`. Defense in depth ensures a `customCatalog`, a future
 * allowlist change, or an unscoped caller record cannot leak restricted data:
 *
 *   1. Confidential case, domestic-violence, survivor, and sheltered-intake
 *      capabilities (and confidential bypass arguments) are refused for ALL
 *      external MCP callers, regardless of role.
 *   2. Raw resident or employee bank accounts, payroll records, SSNs, and
 *      payee-level transaction feeds are refused for ALL external MCP callers.
 *   3. Organization donor-PII capabilities are refused unless the caller holds
 *      BOTH explicit `mcp:donors:read` scope AND verified workspace donor-read
 *      standing (`D-2026-10-06c`).
 *   4. Every workspace read enforces `mcp:read`, `nonprofit_agent_access`
 *      opt-in, record-kind standing (`finance`, `donors`, `volunteers`), and
 *      seat role-tier clearance per capability.
 *
 * Pure, deterministic, zero I/O, no `any`, no em dashes.
 */

import {
  canSeeKind,
  decideRecordAccess,
  isLeadershipRole,
  type RecordAccess,
} from '../../../../packages/access/mod.ts';
import { AGENTS_OFF_MESSAGE } from '../../_shared/nonprofitAgentAccess.ts';
import { MCP_READ_SCOPE } from '../../_shared/philApiAuth.ts';
import { kindForCapability, noAccessSentence } from '../../_shared/philV3/access/recordKinds.ts';
import {
  defaultCapabilitiesForRole,
  getRelationshipRoleTier,
  isToolAllowedForRelationship,
  relationshipRefusalSentence,
  VOLUNTEER_ALLOWED_TOOLS,
} from '../../_shared/philV3/toolPacks/relationshipToolGate.ts';
import type { Capability } from '../../_shared/world-model/registry/types.ts';
import type { McpCaller } from './caller.ts';

/** Explicit scope required alongside verified donor standing for org donor reads. */
export const MCP_DONOR_READ_SCOPE = 'mcp:donors:read' as const;

export type McpReadRefusalReason =
  | 'not_read_only'
  | 'staff_only_capability'
  | 'confidential_case_restricted'
  | 'raw_bank_or_payroll_restricted'
  | 'missing_read_scope'
  | 'supporter_scope_required'
  | 'missing_donor_read_scope'
  | 'donor_standing_denied'
  | 'workspace_scope_required'
  | 'org_agent_access_disabled'
  | 'missing_nonprofit_id'
  | 'missing_principal_id'
  | 'record_kind_denied'
  | 'role_tier_denied';

export type McpReadGuardDecision =
  { ok: true } | { ok: false; status: 403; reason: McpReadRefusalReason; error: string };

export type GuardedCapabilityShape = Pick<Capability, 'name' | 'access' | 'scope'> & {
  domain?: string;
  tags?: readonly string[];
};

const SELF_SCOPED_SUPPORTER_READS: ReadonlySet<string> = new Set([
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
]);

const CONFIDENTIAL_DOMAINS: ReadonlySet<string> = new Set([
  'cases',
  'case_management',
  'confidential',
  'dv',
  'domestic_violence',
  'hmis_confidential',
]);

const CONFIDENTIAL_TAGS: ReadonlySet<string> = new Set([
  'confidential',
  'confidential_case',
  'confidential_notes',
  'dv',
  'domestic_violence',
  'vawa',
  'survivor',
  'hmis_pii',
  'case_notes',
  'shelter_intake',
]);

const RAW_BANK_OR_PAYROLL_TAGS: ReadonlySet<string> = new Set([
  'raw_bank',
  'bank_account',
  'payroll_raw',
  'payroll_pii',
  'resident_bank',
  'ssn',
  'plaid_raw',
]);

const RAW_BANK_OR_PAYROLL_EXACT_NAMES: ReadonlySet<string> = new Set([
  'list_recent_transactions',
  'list_uncoded_transactions',
  'payroll_allocate',
  'payroll_split',
  'payroll_and_accounts',
]);

const ORG_DONOR_CAPABILITY_NAMES: ReadonlySet<string> = new Set([
  'list_top_donors',
  'list_lapsed_donors',
  'list_recent_donations',
  'get_donor_call_list',
  'get_giving_summary',
]);

const CONFIDENTIAL_NAME_RE =
  /(?:^|[_-])(confidential|case_note|case_notes|client_case|confidential_case|dv|domestic_violence|survivor|vawa|shelter_intake|hmis_client)(?:$|[_-])/i;

const RAW_BANK_OR_PAYROLL_NAME_RE =
  /(?:^|[_-])(payroll|bank_account|bank_accounts|bank_feed|routing_number|ach_account|plaid_raw|plaid_transaction|plaid_transactions|plaid_account|plaid_accounts|resident_bank|employee_compensation|w2|1099|ssn)(?:$|[_-])/i;

function deny(reason: McpReadRefusalReason, error: string): McpReadGuardDecision {
  return { ok: false, status: 403, reason, error };
}

function hasConfidentialArgBypass(args: Record<string, unknown> | undefined): boolean {
  if (!args) return false;
  if (
    args.include_confidential === true ||
    args.includeConfidential === true ||
    args.confidential === true
  ) {
    return true;
  }
  const entity = typeof args.entity === 'string' ? args.entity.trim().toLowerCase() : '';
  return entity === 'confidential_notes' || entity === 'confidential_cases' || entity === 'dv_case';
}

function hasRawBankOrPayrollArgBypass(args: Record<string, unknown> | undefined): boolean {
  if (!args) return false;
  if (
    args.include_bank_account === true ||
    args.includeBankAccount === true ||
    args.include_ssn === true ||
    args.includeSsn === true
  ) {
    return true;
  }
  const entity = typeof args.entity === 'string' ? args.entity.trim().toLowerCase() : '';
  return entity === 'payroll' || entity === 'bank_accounts' || entity === 'resident_bank';
}

/**
 * Check whether a capability name, descriptor, or argument set falls into the
 * unconditional MCP blocklist (confidential/DV case records or raw bank/payroll).
 */
export function checkHardBlockedMcpRead(
  name: string,
  cap?: { name: string; domain?: string; tags?: readonly string[] },
  args?: Record<string, unknown>,
): McpReadGuardDecision {
  const cleanName = name.trim();
  const domain = cap?.domain?.trim().toLowerCase() ?? '';
  const tags = (cap?.tags ?? []).map((t) => t.trim().toLowerCase());

  if (
    CONFIDENTIAL_DOMAINS.has(domain) ||
    tags.some((t) => CONFIDENTIAL_TAGS.has(t)) ||
    CONFIDENTIAL_NAME_RE.test(cleanName) ||
    hasConfidentialArgBypass(args)
  ) {
    return deny(
      'confidential_case_restricted',
      'Confidential case, domestic-violence, and survivor records are never served to external MCP agents.',
    );
  }

  if (
    RAW_BANK_OR_PAYROLL_EXACT_NAMES.has(cleanName) ||
    tags.some((t) => RAW_BANK_OR_PAYROLL_TAGS.has(t)) ||
    RAW_BANK_OR_PAYROLL_NAME_RE.test(cleanName) ||
    hasRawBankOrPayrollArgBypass(args)
  ) {
    return deny(
      'raw_bank_or_payroll_restricted',
      'Raw resident or employee bank accounts, payroll records, and payee-level ledger lines are never served to external MCP agents.',
    );
  }

  return { ok: true };
}

function computeCallerRecordAccess(role: string, caller: McpCaller): RecordAccess {
  return decideRecordAccess({
    resolved: true,
    isPlatformAdmin: false,
    isOwner: role === 'owner' || role === 'founder',
    isOrgAdmin: isLeadershipRole(role),
    team: {
      role,
      capabilities: caller.capabilities ?? defaultCapabilitiesForRole(role),
      allowedTabs: caller.allowedTabs ?? null,
    },
  });
}

/**
 * True only when a caller holds verified workspace standing to read organization
 * donor records (active leadership or authorized finance/development director
 * seat, workspace scope, agent switch enabled, and donors not denied).
 */
export function hasVerifiedDonorReadStanding(caller: McpCaller): boolean {
  const role = (caller.role ?? '').trim().toLowerCase();
  if (!role || role === 'donor') return false;
  if (caller.callerScope === 'donor_portal' || caller.callerScope === 'public') return false;
  if (caller.orgAgentSwitchEnabled === false) return false;
  if (caller.nonprofitId.trim().length === 0) return false;
  if (caller.deniedRecordKinds?.includes('donors')) return false;
  if (getRelationshipRoleTier(role) > 2) return false;
  return canSeeKind(computeCallerRecordAccess(role, caller), 'donors');
}

function isOrgDonorCapability(cap: GuardedCapabilityShape): boolean {
  if (SELF_SCOPED_SUPPORTER_READS.has(cap.name) || cap.name === 'prepare_giving_link') {
    return false;
  }
  if (ORG_DONOR_CAPABILITY_NAMES.has(cap.name)) return true;
  if (cap.domain === 'donors' || kindForCapability(cap) === 'donors') return true;
  return (cap.tags ?? []).some((t) => t.trim().toLowerCase() === 'donors');
}

/**
 * Enforce least-privilege principal standing before running any MCP read tool.
 */
export function assertMcpReadPermitted(
  cap: GuardedCapabilityShape,
  caller: McpCaller,
  args?: Record<string, unknown>,
): McpReadGuardDecision {
  const hardBlock = checkHardBlockedMcpRead(cap.name, cap, args);
  if (!hardBlock.ok) return hardBlock;

  if (cap.access !== 'read') {
    return deny('not_read_only', `Tool '${cap.name}' is not a read-only MCP capability.`);
  }
  if (cap.scope === 'staff') {
    return deny('staff_only_capability', `Tool '${cap.name}' is restricted to platform staff.`);
  }
  if (!caller.scopes.includes(MCP_READ_SCOPE)) {
    return deny('missing_read_scope', `This connection lacks ${MCP_READ_SCOPE} permission.`);
  }

  const role = (caller.role ?? '').trim().toLowerCase();

  if (SELF_SCOPED_SUPPORTER_READS.has(cap.name)) {
    if (caller.callerScope !== 'donor_portal' && role !== 'donor') {
      return deny(
        'supporter_scope_required',
        `Tool '${cap.name}' is available only to authenticated Donor Portal supporters.`,
      );
    }
    if (caller.createdBy.trim().length === 0) {
      return deny(
        'missing_principal_id',
        'Self-scoped supporter reads require a verified user identity.',
      );
    }
    return { ok: true };
  }

  if (isOrgDonorCapability(cap)) {
    if (!caller.scopes.includes(MCP_DONOR_READ_SCOPE)) {
      return deny(
        'missing_donor_read_scope',
        `Organization donor records require explicit ${MCP_DONOR_READ_SCOPE} scope and isolated donor-read standing.`,
      );
    }
    if (!hasVerifiedDonorReadStanding(caller)) {
      return deny('donor_standing_denied', noAccessSentence('donors'));
    }
    return { ok: true };
  }

  if (cap.name === 'recall_personal_memory') {
    if (caller.createdBy.trim().length === 0) {
      return deny(
        'missing_principal_id',
        'Personal memory reads require a verified user identity.',
      );
    }
    return { ok: true };
  }

  if (cap.scope === 'public') {
    return { ok: true };
  }

  if (
    caller.callerScope === 'donor_portal' ||
    caller.callerScope === 'public' ||
    role === 'donor'
  ) {
    return deny(
      'workspace_scope_required',
      relationshipRefusalSentence(cap.name, {
        role: caller.role,
        callerScope: caller.callerScope ?? 'public',
      }),
    );
  }
  if (caller.orgAgentSwitchEnabled === false) {
    return deny('org_agent_access_disabled', AGENTS_OFF_MESSAGE);
  }
  if (caller.nonprofitId.trim().length === 0) {
    return deny(
      'missing_nonprofit_id',
      'Workspace reads require a verified organization binding on the agent credential.',
    );
  }

  const kind = kindForCapability(cap);
  if (kind !== null) {
    if (caller.deniedRecordKinds?.includes(kind)) {
      return deny('record_kind_denied', noAccessSentence(kind));
    }
    if (role && !canSeeKind(computeCallerRecordAccess(role, caller), kind)) {
      return deny('record_kind_denied', noAccessSentence(kind));
    }
  }

  if (role) {
    const tier = getRelationshipRoleTier(role);
    if (tier >= 5 && !VOLUNTEER_ALLOWED_TOOLS.has(cap.name)) {
      return deny(
        'role_tier_denied',
        relationshipRefusalSentence(cap.name, {
          role: caller.role,
          roleTier: tier,
          callerScope: 'workspace',
        }),
      );
    }
    const allowedForRole = isToolAllowedForRelationship(cap.name, {
      role,
      roleTier: tier,
      capabilities: caller.capabilities ?? defaultCapabilitiesForRole(role),
      allowedTabs: caller.allowedTabs ?? null,
      callerScope: 'workspace',
    });
    if (!allowedForRole) {
      return deny(
        'role_tier_denied',
        relationshipRefusalSentence(cap.name, {
          role: caller.role,
          roleTier: tier,
          callerScope: 'workspace',
        }),
      );
    }
  }

  return { ok: true };
}
