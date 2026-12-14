/**
 * Phil headless run: the acting-user re-check (Edge / Deno runtime).
 *
 * A scheduled run carries no JWT, so nothing upstream proves the installer is
 * still in the org. This module asks, before any read: does the acting user
 * still hold an ACTIVE `nonprofit_team` or `nonprofit_admins` row that carries
 * a role? Narrower than `userCanAccessNonprofit` on purpose: the org-owner and
 * platform-admin legs are human-session conveniences, and a task acting with
 * nobody watching runs only for a person the org still lists.
 *
 * The membership returned feeds `decidePhilWrite`, so when both rows exist the
 * higher authority wins. A query failure with no active row found is reported
 * as `unavailable`, never as a denial and never as a grant.
 *
 * No `any`. No em dashes.
 */

import { effectiveOperatorRole } from '../../philApproverResolverShared.ts';
import { OPERATOR_ROLE_RANK } from '../../philOperatorRoleRank.ts';
import type { GateClient, PhilWriteMembership } from '../../philWriteGate.ts';

export type HeadlessMembershipCheck =
  | { kind: 'active'; membership: PhilWriteMembership; via: 'team' | 'admins' }
  | { kind: 'inactive' }
  | { kind: 'unavailable' };

type Found = { membership: PhilWriteMembership; via: 'team' | 'admins' };

function roleOf(row: Record<string, unknown> | undefined, key: string): string | null {
  const value = row?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function rank(membership: PhilWriteMembership): number {
  const role = effectiveOperatorRole({
    id: '',
    profile_id: null,
    role: membership.role ?? null,
    operator_role: membership.operator_role ?? null,
    status: null,
    job_title: null,
    full_name: null,
    first_name: null,
  });
  return OPERATOR_ROLE_RANK[role.toLowerCase()] ?? 0;
}

/** Read one active row; `null` data means none, `undefined` means the read failed. */
async function activeRow(
  client: GateClient,
  table: 'nonprofit_team' | 'nonprofit_admins',
  columns: string,
  userColumn: 'profile_id' | 'user_id',
  nonprofitId: string,
  userId: string,
): Promise<Record<string, unknown> | null | undefined> {
  try {
    const result = await client
      .from(table)
      .select(columns)
      .eq('nonprofit_id', nonprofitId)
      .eq(userColumn, userId)
      .eq('status', 'active')
      .limit(1);
    if (result.error) return undefined;
    return result.data?.[0] ?? null;
  } catch {
    return undefined;
  }
}

export async function checkActingMember(
  client: GateClient,
  nonprofitId: string,
  userId: string,
): Promise<HeadlessMembershipCheck> {
  if (nonprofitId.trim().length === 0 || userId.trim().length === 0) return { kind: 'inactive' };
  const found: Found[] = [];

  const team = await activeRow(
    client,
    'nonprofit_team',
    'role, operator_role',
    'profile_id',
    nonprofitId,
    userId,
  );
  const teamRole = roleOf(team ?? undefined, 'role');
  const teamOperatorRole = roleOf(team ?? undefined, 'operator_role');
  if (teamRole || teamOperatorRole) {
    found.push({ membership: { role: teamRole, operator_role: teamOperatorRole }, via: 'team' });
  }

  const admins = await activeRow(
    client,
    'nonprofit_admins',
    'role',
    'user_id',
    nonprofitId,
    userId,
  );
  const adminRole = roleOf(admins ?? undefined, 'role');
  if (adminRole)
    found.push({ membership: { role: adminRole, operator_role: null }, via: 'admins' });

  if (found.length > 0) {
    const best = found.reduce((a, b) => (rank(b.membership) > rank(a.membership) ? b : a));
    return { kind: 'active', ...best };
  }
  return team === undefined || admins === undefined
    ? { kind: 'unavailable' }
    : { kind: 'inactive' };
}
