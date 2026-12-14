import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getSupabaseClient } from '../domainRouter.ts';
import { OPERATOR_ROLE_RANK } from '../philOperatorRoleRank.ts';
import { MEMORY_SELECT_COLUMNS } from './contracts.ts';

interface OperatorRoleRecord extends Record<string, unknown> {
  role?: string | null;
  operator_role?: string | null;
  capabilities?: unknown;
}

export interface MembershipRecord extends OperatorRoleRecord {
  id: string;
}

const mapLegacyRoleToOperatorRole = (role?: string | null): string => {
  switch ((role || '').trim().toLowerCase()) {
    case 'owner':
    case 'founder':
      return 'owner';
    case 'admin':
    case 'executive_director':
      return 'admin';
    case 'board_chair':
    case 'board_member':
      return 'approver';
    case 'volunteer':
    case 'guest':
      return 'viewer';
    default:
      return 'operator';
  }
};

export const getEffectiveOperatorRole = (membership?: OperatorRoleRecord) =>
  membership?.operator_role || mapLegacyRoleToOperatorRole(membership?.role);

export const hasOperatorRole = (
  membership: OperatorRoleRecord,
  minimumRole: 'viewer' | 'operator' | 'approver' | 'admin' | 'owner',
) =>
  (OPERATOR_ROLE_RANK[getEffectiveOperatorRole(membership)] ?? 0) >=
  (OPERATOR_ROLE_RANK[minimumRole] ?? 0);

/**
 * Client-visible message for when the membership LOOKUP itself fails (network /
 * PostgREST fault), as opposed to a definitive "no membership row". The domain
 * router maps it to 503 so an infra blip is never presented as an access
 * denial. Keep the string in sync with `normalizeDomainRouterError`.
 */
export const MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE =
  'Could not verify workspace access. Please retry.';

// Narrow structural slice of the supabase-js chain used by requireMembership;
// a real SupabaseClient is assignable, and tests can inject a fake without
// casts (same pattern as _shared/assertNonprofitMembership.ts).
interface MembershipFilterBuilder {
  eq: (column: string, value: string) => MembershipFilterBuilder;
  limit: (
    count: number,
  ) => PromiseLike<{ data: MembershipRecord[] | null; error: { message?: string } | null }>;
}

interface MembershipClient {
  from: (table: string) => { select: (columns: string) => MembershipFilterBuilder };
}

/**
 * Authoritative membership check using the service-role client. The caller must
 * supply `profileId` from a verified JWT (`getRequestUser`); we intentionally
 * bypass RLS here so a correct team row cannot be hidden by policy quirks.
 * Membership means an ACTIVE `nonprofit_team` row; see the status filter below
 * for what the CHECK constraint permits and why nothing looser is a member.
 *
 * Failure semantics matter here: "the row is not there" is a denial, but "the
 * query could not run" is not. The dashboard fires several membership-gated
 * phil-ops calls concurrently on load, and a transient PostgREST failure used
 * to surface as "You do not have access to this nonprofit workspace." for
 * fully active members (one retry + a distinct 503 message fix that).
 */
export const requireMembership = async (
  nonprofitId: string,
  profileId: string,
  supabase: MembershipClient = getSupabaseClient(),
) => {
  const runQuery = () =>
    supabase
      .from('nonprofit_team')
      .select('id, nonprofit_id, profile_id, role, operator_role, capabilities, status')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', profileId)
      // nonprofit_team_status_check permits exactly ('pending','active',
      // 'inactive'), and only 'active' is a member. This filter used to read
      // .in('status', ['active','invited']); 'invited' is not a value the
      // constraint permits, so that arm matched nothing and the gate was
      // already active-only in effect. 'pending' IS permitted and IS writable:
      // nonprofit_team_update_norm constrains WHO may update WHICH member, not
      // the status value, and authenticated holds UPDATE, so the browser
      // passthrough teamApi.updateMember can set it (src/api/domains/team.ts).
      // No flow produces one today: the column defaults to 'active', both
      // in-database writers (accept_team_invitation, provision_demo_workspace)
      // write 'active', and send-team-invitation records the invite in
      // nonprofit_invitations rather than granting a not-yet-a-member team row.
      // Such a row denies here regardless, which is the safe direction, so
      // there is no legitimate state to widen to. Requiring 'active' matches
      // the siblings _shared/assertNonprofitMembership.ts,
      // _shared/philAccess.ts and _shared/contentAi/authNonprofit.ts.
      .eq('status', 'active')
      // limit(1) instead of maybeSingle() so an unexpected second row can never
      // turn the check into an error. nonprofit_team is UNIQUE on
      // (nonprofit_id, profile_id), so this is belt and braces; the status
      // ordering that used to rank 'active' above 'invited' went with the value.
      .limit(1);

  let { data, error } = await runQuery();
  if (error) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    ({ data, error } = await runQuery());
  }
  if (error) {
    console.error(
      `[phil-access] membership lookup failed (infra, not a denial) nonprofit=${nonprofitId}:`,
      error.message || error,
    );
    throw new Error(MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE);
  }

  const membership = data?.[0];
  if (!membership) {
    throw new Error('You do not have access to this nonprofit workspace.');
  }

  return membership;
};

export const requireOperatorAccess = async (
  nonprofitId: string,
  profileId: string,
  minimumRole: 'viewer' | 'operator' | 'approver' | 'admin' | 'owner',
) => {
  const membership = await requireMembership(nonprofitId, profileId);
  if (!hasOperatorRole(membership, minimumRole)) {
    throw new Error('Your role does not allow this Phil operator action.');
  }
  return membership;
};

export const loadVisibleMemoryEntries = async (
  supabase: SupabaseClient,
  {
    nonprofitId,
    assistantKey,
    memoryType,
    status,
    taskId,
    limit = 50,
    cursor,
  }: {
    nonprofitId: string;
    assistantKey?: string | null;
    memoryType?: string | null;
    status?: string | null;
    taskId?: string | null;
    limit?: number;
    cursor?: string | null;
  },
) => {
  let query = supabase
    .from('phil_memory_entries')
    .select(MEMORY_SELECT_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 100));

  if (assistantKey) query = query.eq('assistant_key', assistantKey);
  if (memoryType) query = query.eq('memory_type', memoryType);
  if (status) query = query.eq('status', status);
  if (taskId) query = query.eq('task_id', taskId);
  if (cursor) query = query.lt('updated_at', cursor);

  const { data, error } = await query;
  return {
    data: data || [],
    error,
    nextCursor:
      data && data.length === Math.min(Math.max(limit, 1), 100)
        ? data[data.length - 1]?.updated_at || null
        : null,
  };
};
