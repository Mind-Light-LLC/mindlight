// ═══════════════════════════════════════════════════════════════════════════
// Staff-portal authentication for privileged internal Edge Functions.
// Defense in depth: route already enforces `@mindlight.studio`, and the
// service-role function double-checks both the email domain AND the
// `profiles.user_type = 'platform_admin'` row.
// ═══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getRequestUser } from './domainRouter.ts';

const STAFF_DOMAIN = '@mindlight.studio';

export type StaffPrincipal = {
  userId: string;
  email: string;
};

export type StaffProfileReader = Pick<SupabaseClient, 'from'>;

export class StaffOpsAuthError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Validate the caller and return their principal. Throws StaffOpsAuthError
 * with a clean 401/403 if anything is off; callers catch and turn it into
 * a JSON response.
 *
 * @param req incoming request carrying the caller's bearer JWT
 * @param adminClient service-role client used for the privileged profiles read
 */
export async function assertStaffPlatformAdmin(
  req: Request,
  adminClient: StaffProfileReader,
): Promise<StaffPrincipal> {
  // getRequestUser passes the bearer JWT to auth.getUser() explicitly;
  // argless getUser() needs a stored session, which never exists inside an
  // Edge function, so it rejected every caller.
  let user;
  try {
    user = await getRequestUser(req);
  } catch {
    throw new StaffOpsAuthError('Invalid or expired session.', 401, 'UNAUTHORIZED');
  }
  if (!user) {
    throw new StaffOpsAuthError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  const email = (user.email ?? '').toLowerCase();
  if (!email.endsWith(STAFF_DOMAIN)) {
    throw new StaffOpsAuthError('Staff account required.', 403, 'FORBIDDEN_DOMAIN');
  }

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('user_type')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new StaffOpsAuthError('Could not verify staff role.', 500, 'PROFILE_LOOKUP_FAILED');
  }
  if (!profile || profile.user_type !== 'platform_admin') {
    throw new StaffOpsAuthError('platform_admin role required.', 403, 'FORBIDDEN_ROLE');
  }

  return { userId: user.id, email };
}
