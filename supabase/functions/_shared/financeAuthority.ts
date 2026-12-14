/**
 * Tiered org authority on the Edge, above plain membership (SEC-SWEEP-1004-B).
 *
 * Several service-role functions used to authorize privileged writes (CRM
 * credentials, bank links, ledger rows) on membership alone, so any active
 * member could do what the database's own policies reserve for an admin or a
 * finance holder. This module reads the facts once and answers three tiers:
 *
 *   - `isOrgAdmin` (`orgAdminRole.ts`): platform admin, `nonprofits.owner_id`,
 *     or an ACTIVE team row with a leadership role.
 *   - `hasConnectorAdminAuthority`: org admin, or an ACTIVE team row holding
 *     `feature:settings_admin`. Mirrors the live `integration_connectors`
 *     write policy, `user_has_capability(nonprofit_id, 'feature:settings_admin')`.
 *   - `hasFinanceAuthority`: org admin, or an ACTIVE team row holding
 *     `feature:financial_command_center`. Mirrors the live
 *     `financial_transactions` write policy.
 *   - `isBankFinanceAdmin`: plaid-api's bank-data rule. An explicit
 *     `operator_role` decides (admin/owner only); without one, the org-admin rule.
 *
 * Only `status = 'active'` team rows count (the check constraint also permits
 * 'pending' and 'inactive', neither of which is a member). No `any`.
 */

import { isOrgAdmin } from './orgAdminRole.ts';

export const SETTINGS_ADMIN_CAPABILITY = 'feature:settings_admin';
export const FINANCE_CAPABILITY = 'feature:financial_command_center';
const BANK_OPERATOR_ROLES: readonly string[] = ['admin', 'owner'];

export const AUTHORITY_CHECK_UNAVAILABLE_MESSAGE =
  'Could not verify workspace access. Please retry.';

export interface OrgAuthorityFacts {
  userId: string;
  /** `profiles.user_type` of the caller. */
  userType: string | null;
  /** `nonprofits.owner_id` of the organization. */
  nonprofitOwnerId: string | null;
  /** The caller's ACTIVE `nonprofit_team` row in this organization, if any. */
  teamRole: string | null;
  operatorRole: string | null;
  capabilities: readonly string[];
}

const adminInput = (f: OrgAuthorityFacts) => ({
  userId: f.userId,
  userType: f.userType,
  nonprofitOwnerId: f.nonprofitOwnerId,
  teamRole: f.teamRole,
});

export function isOrgAdminFromFacts(facts: OrgAuthorityFacts): boolean {
  return isOrgAdmin(adminInput(facts));
}

export function hasConnectorAdminAuthority(facts: OrgAuthorityFacts): boolean {
  if (isOrgAdminFromFacts(facts)) return true;
  return Boolean(facts.userId) && facts.capabilities.includes(SETTINGS_ADMIN_CAPABILITY);
}

export function hasFinanceAuthority(facts: OrgAuthorityFacts): boolean {
  if (isOrgAdminFromFacts(facts)) return true;
  return Boolean(facts.userId) && facts.capabilities.includes(FINANCE_CAPABILITY);
}

export function isBankFinanceAdmin(facts: OrgAuthorityFacts): boolean {
  if (!facts.userId) return false;
  if (facts.userType === 'platform_admin') return true;
  if (facts.nonprofitOwnerId && facts.nonprofitOwnerId === facts.userId) return true;
  if (facts.operatorRole) return BANK_OPERATOR_ROLES.includes(facts.operatorRole);
  return isOrgAdminFromFacts(facts);
}

/**
 * finance-orchestrator's ledger predicate: does this request write
 * `financial_transactions`? `payload_type: 'expense_or_income'` does, and so
 * does the QuickBooks standardizer, the only one that yields a `ledger_entry`.
 */
export function ledgerWriteRequested(payloadType: unknown, normalizedProvider: string): boolean {
  return payloadType === 'expense_or_income' || normalizedProvider === 'quickbooks';
}

// Narrow structural slice of the supabase-js chain, so every pinned client
// version used by the callers is assignable and tests can inject a fake.
type QueryResult = { data: unknown; error: unknown };
interface FactsFilter extends PromiseLike<QueryResult> {
  eq: (column: string, value: string) => FactsFilter;
  limit: (count: number) => PromiseLike<QueryResult>;
}
export interface FactsClient {
  from: (table: string) => { select: (columns: string) => FactsFilter };
}

type Row = Record<string, unknown>;

async function firstRow(query: PromiseLike<QueryResult>): Promise<Row | null> {
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error(AUTHORITY_CHECK_UNAVAILABLE_MESSAGE);
  const row = data[0];
  return row && typeof row === 'object' ? (row as Row) : null;
}

const text = (row: Row | null, key: string): string | null => {
  const v = row?.[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
};

const textList = (row: Row | null, key: string): string[] => {
  const v = row?.[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};

/**
 * Read the caller's authority facts on the service-role client. Throws
 * AUTHORITY_CHECK_UNAVAILABLE_MESSAGE when any read fails, so an infra fault
 * never reads as a grant (or as a denial of a real admin).
 */
export async function loadOrgAuthorityFacts(
  db: FactsClient,
  userId: string,
  nonprofitId: string,
): Promise<OrgAuthorityFacts> {
  const [profile, org, team] = await Promise.all([
    firstRow(db.from('profiles').select('user_type').eq('id', userId).limit(1)),
    firstRow(db.from('nonprofits').select('owner_id').eq('id', nonprofitId).limit(1)),
    firstRow(
      db
        .from('nonprofit_team')
        .select('role, operator_role, capabilities')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', userId)
        .eq('status', 'active')
        .limit(1),
    ),
  ]);
  return {
    userId,
    userType: text(profile, 'user_type'),
    nonprofitOwnerId: text(org, 'owner_id'),
    teamRole: text(team, 'role'),
    operatorRole: text(team, 'operator_role'),
    capabilities: textList(team, 'capabilities'),
  };
}
