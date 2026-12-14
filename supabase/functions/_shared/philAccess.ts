/**
 * Shared nonprofit workspace access checks for Phil-adjacent edge functions.
 *
 * Failure semantics matter here (same incident class as `requireMembership` in
 * philEnterprise.ts, 2026-07-21): "the row is not there" is a denial, but "the
 * query could not run" is not. Each leg below used to ignore `error` and fall
 * through, so a transient PostgREST failure surfaced as "You do not have
 * access to this nonprofit workspace" (403) at fully active members. Now a
 * failed leg retries once; a later leg's definitive yes still grants access;
 * and only "no definitive yes AND at least one leg failed" throws the
 * retryable message below instead of returning false.
 */

/**
 * Client-visible message for when the access LOOKUP itself fails (network /
 * PostgREST fault), as opposed to a definitive "no access". The domain router
 * maps it to 503 MEMBERSHIP_CHECK_UNAVAILABLE so an infra blip is never
 * presented as an access denial. Same string as
 * `MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE` in philEnterprise.ts, duplicated so
 * this module stays dependency-free (philEnterprise pulls heavy modules into
 * every bundle); equality with that constant and the router's substring match
 * are both test-enforced (tests/phil-access-nonprofit.test.ts).
 */
export const MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE =
  'Could not verify workspace access. Please retry.';

type AccessRow = Record<string, unknown>;
type AccessError = { message?: string } | null;

// Narrow structural slice of the supabase-js chain used below; a real
// SupabaseClient is assignable, and tests can inject a fake without casts
// (same pattern as _shared/assertNonprofitMembership.ts and the
// requireMembership fix in _shared/philEnterprise.ts).
interface AccessFilterBuilder {
  eq: (column: string, value: string) => AccessFilterBuilder;
  limit: (count: number) => PromiseLike<{ data: AccessRow[] | null; error: AccessError }>;
  maybeSingle: () => PromiseLike<{ data: AccessRow | null; error: AccessError }>;
}

interface AccessClient {
  from: (table: string) => { select: (columns: string) => AccessFilterBuilder };
}

const RETRY_DELAY_MS = 150;

const queryWithRetry = async <T extends { error: AccessError }>(
  runQuery: () => PromiseLike<T>,
): Promise<T> => {
  let result = await runQuery();
  if (result.error) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    result = await runQuery();
  }
  return result;
};

/**
 * True when the user is an active team member of the org, an active org admin,
 * a platform admin, or the org's owner. Throws
 * MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE (503 via the domain router, retryable)
 * when no leg said yes and at least one leg's query failed after a retry,
 * because access can then be neither granted nor denied.
 */
export async function userCanAccessNonprofit(
  admin: AccessClient,
  userId: string,
  nonprofitId: string,
): Promise<boolean> {
  let lookupFailed = false;
  const noteLookupFailure = (leg: string, error: { message?: string }) => {
    lookupFailed = true;
    console.error(
      `[phil-access] ${leg} lookup failed (infra, not a denial) nonprofit=${nonprofitId}:`,
      error.message || error,
    );
  };

  // limit(1) instead of maybeSingle() so a duplicate active row (data bug)
  // can never turn this leg into an error.
  const team = await queryWithRetry(() =>
    admin
      .from('nonprofit_team')
      .select('id,status')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', userId)
      .eq('status', 'active')
      .limit(1),
  );
  if (team.error) noteLookupFailure('nonprofit_team', team.error);
  else if (team.data?.[0]?.id) return true;

  // Provisioning's identity spine. The claim path writes nonprofit_admins
  // (active, role owner/admin) BEFORE nonprofit_team, and a provision that dies
  // or heals between those writes leaves an admin with no team row. That exact
  // state fired the first post-signup Phil turn on 2026-08-24 and the denial
  // was wrong: the admins row is service-role-written only (verified on prod:
  // authenticated holds no INSERT and no UPDATE policy exists), so an active
  // row here is the same trust level as a team row. Only 'active' grants; the
  // status check permits ('active','pending','revoked') and the other two are
  // not members, mirroring the team leg's discipline.
  const orgAdmin = await queryWithRetry(() =>
    admin
      .from('nonprofit_admins')
      .select('id,status')
      .eq('nonprofit_id', nonprofitId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .limit(1),
  );
  if (orgAdmin.error) noteLookupFailure('nonprofit_admins', orgAdmin.error);
  else if (orgAdmin.data?.[0]?.id) return true;

  const profile = await queryWithRetry(() =>
    admin.from('profiles').select('user_type').eq('id', userId).maybeSingle(),
  );
  if (profile.error) noteLookupFailure('profiles', profile.error);
  else if (profile.data?.user_type === 'platform_admin') return true;

  const owner = await queryWithRetry(() =>
    admin.from('nonprofits').select('owner_id').eq('id', nonprofitId).maybeSingle(),
  );
  if (owner.error) noteLookupFailure('nonprofits', owner.error);
  else if (owner.data?.owner_id && owner.data.owner_id === userId) return true;

  if (lookupFailed) {
    throw new Error(MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE);
  }
  return false;
}
