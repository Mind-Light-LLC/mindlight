/**
 * Resolve the org-admin rule (`../../orgAdminRole.ts`) for a capability call.
 *
 * Reads the three facts the rule needs on the service-role client: the
 * caller's `profiles.user_type`, the organization's `nonprofits.owner_id`, and
 * the caller's ACTIVE `nonprofit_team.role` in THIS organization (an admin of
 * another organization is not an admin here). Nothing it reads is returned.
 *
 * Three answers, not two: `unknown` when a read errored, so the caller can say
 * the check did not complete instead of telling a real admin they are not one.
 * `unknown` never grants access. Read only. No `any`. No em dashes.
 */

import { isOrgAdmin } from '../../orgAdminRole.ts';
import type { CapabilityContext } from './types.ts';

export type OrgAdminVerdict = 'admin' | 'not_admin' | 'unknown';

type Row = Record<string, unknown>;
type Read = { row: Row | null; failed: boolean };

async function first(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<Read> {
  try {
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return { row: null, failed: true };
    const row = data[0];
    return {
      row: row && typeof row === 'object' ? (row as Row) : null,
      failed: false,
    };
  } catch {
    return { row: null, failed: true };
  }
}

const text = (row: Row | null, key: string): string | null => {
  const v = row?.[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
};

/** Whether `ctx.userId` is an admin of `ctx.nonprofitId`. Never throws. */
export async function resolveOrgAdmin(ctx: CapabilityContext): Promise<OrgAdminVerdict> {
  const { userId, nonprofitId, db } = ctx;
  if (!userId || !nonprofitId) return 'not_admin';
  const asQuery = (q: unknown) => q as PromiseLike<{ data: unknown; error: unknown }>;
  const [profile, org, team] = await Promise.all([
    first(asQuery(db.from('profiles').select('user_type').eq('id', userId).limit(1))),
    first(asQuery(db.from('nonprofits').select('owner_id').eq('id', nonprofitId).limit(1))),
    first(
      asQuery(
        db
          .from('nonprofit_team')
          .select('role')
          .eq('nonprofit_id', nonprofitId)
          .eq('profile_id', userId)
          .eq('status', 'active')
          .limit(1),
      ),
    ),
  ]);
  const admin = isOrgAdmin({
    userId,
    userType: text(profile.row, 'user_type'),
    nonprofitOwnerId: text(org.row, 'owner_id'),
    teamRole: text(team.row, 'role'),
  });
  if (admin) return 'admin';
  // A fact that could not be read might have granted access; say so.
  if (profile.failed || org.failed || team.failed) return 'unknown';
  return 'not_admin';
}
