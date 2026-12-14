import { MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE } from './philAccess.ts';

export { MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE };

type MembershipError = { message?: string } | null;

// Mirrors the real supabase-js chain (from -> select -> eq -> maybeSingle):
// eq/maybeSingle live on the filter builder returned by select(), not on the
// query builder itself, so a real SupabaseClient is structurally assignable
// without unsafe casts. maybeSingle is PromiseLike, not Promise, because
// PostgrestBuilder only implements `then`. `error` is optional so narrow test
// fakes returning `{ data }` continue to typecheck cleanly.
interface MinimalFilterBuilder {
  eq: (column: string, value: string) => MinimalFilterBuilder;
  maybeSingle: () => PromiseLike<{ data: unknown | null; error?: MembershipError }>;
}

interface MinimalQueryBuilder {
  select: (columns: string) => MinimalFilterBuilder;
}

interface MinimalUserClient {
  from: (table: string) => MinimalQueryBuilder;
}

const RETRY_DELAY_MS = 150;

async function queryWithTransientRetry<T extends { error?: MembershipError }>(
  runQuery: () => PromiseLike<T>,
): Promise<T> {
  let result = await runQuery();
  if (result.error) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    result = await runQuery();
  }
  return result;
}

/**
 * Ensures profileId can access nonprofitId via ACTIVE team membership or
 * nonprofit ownership.
 *
 * `nonprofit_team.status` is CHECK-constrained to ('pending','active',
 * 'inactive'), and only 'active' is a member. Call sites that hand this helper
 * the service-role client rely on this explicit status filter rather than RLS.
 *
 * Transient PostgREST / network failures retry once per leg and throw
 * `MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE` (503 via domain router / edgeHandler)
 * when no leg returns a definitive match, matching `philAccess.ts`.
 */
export async function assertNonprofitMembership(
  userClient: MinimalUserClient,
  profileId: string,
  nonprofitId: string,
): Promise<void> {
  let lookupFailed = false;
  const noteFailure = (leg: string, error: { message?: string }) => {
    lookupFailed = true;
    console.error(
      `[membership] ${leg} lookup failed (infra, not a denial) nonprofit=${nonprofitId}:`,
      error.message || error,
    );
  };

  const team = await queryWithTransientRetry(() =>
    userClient
      .from('nonprofit_team')
      .select('id')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', profileId)
      .eq('status', 'active')
      .maybeSingle(),
  );
  if (team.error) noteFailure('nonprofit_team', team.error);
  else if (team.data) return;

  const owned = await queryWithTransientRetry(() =>
    userClient
      .from('nonprofits')
      .select('id')
      .eq('id', nonprofitId)
      .eq('owner_id', profileId)
      .maybeSingle(),
  );
  if (owned.error) noteFailure('nonprofits', owned.error);
  else if (owned.data) return;

  if (lookupFailed) {
    throw new Error(MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE);
  }

  throw new Error('You do not have access to this nonprofit workspace.');
}
