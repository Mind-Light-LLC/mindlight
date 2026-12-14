/**
 * Shared platform-admin gate for the nonprofit domain router.
 *
 * The nonprofit-api router deploys with verify_jwt=true, which only proves the
 * caller holds the public anon key, not that a real user is present. The router
 * intentionally serves public actions, so it does not set requireServiceRole;
 * every privileged action must self-gate. Reviewing a claim grants workspace
 * owner/admin access, so it must be restricted to a verified platform admin.
 * This module is that single gate (the extraction the philAccess.ts /
 * authNonprofit.ts inline platform_admin check converges on).
 *
 * The gate keys on TWO signals, both required (fail closed):
 *   1. profiles.user_type === 'platform_admin' (a role, not a plan), read with
 *      the service-role client inside the edge boundary.
 *   2. The verified JWT user's email is on the mindlight.studio domain (the only
 *      live domain for the platform; platform admins are provisioned there).
 *
 * getRequestUser resolves the user from the JWT and returns null for anon /
 * non-user tokens, so an anon caller can never satisfy the gate.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getRequestUser, getSupabaseClient } from './domainRouter.ts';

/** The only live platform domain. Platform admins are provisioned here. */
const PLATFORM_ADMIN_EMAIL_DOMAIN = '@mindlight.studio';

/** Minimal shape of a resolved auth user this gate depends on. */
type ResolvedUser = { id: string; email?: string | null } | null;

/** Resolver seam so tests can drive the gate offline without hitting GoTrue. */
export type UserResolver = (req: Request) => Promise<ResolvedUser>;

/**
 * True only when profiles.user_type === 'platform_admin' for this user id.
 * Fails closed: a missing row, a query error, or any other user_type is false.
 */
export async function isPlatformAdmin(admin: SupabaseClient, userId: string): Promise<boolean> {
  if (!userId) return false;
  const profile = await admin.from('profiles').select('user_type').eq('id', userId).maybeSingle();
  return Boolean(!profile.error && profile.data?.user_type === 'platform_admin');
}

export interface AssertPlatformAdminDeps {
  /** Defaults to the real getRequestUser (GoTrue-backed). Injected in tests. */
  resolveUser?: UserResolver;
  /** Defaults to the real service-role client. Injected in tests. */
  admin?: SupabaseClient;
}

/**
 * Resolve the verified JWT user, then require platform-admin.
 *
 * Throws 'Unauthorized' (mapped to 401 by normalizeDomainRouterError) when there
 * is no user at all: missing Authorization header, the public anon key, or any
 * other non-user token.
 * Throws 'Forbidden' (mapped to 403) when a user is signed in but is not a
 * mindlight.studio platform admin.
 *
 * Returns the verified user id on success. Callers MUST use this id for
 * attribution (e.g. reviewed_by); never trust a body-supplied reviewer id.
 */
export async function assertPlatformAdmin(
  req: Request,
  deps: AssertPlatformAdminDeps = {},
): Promise<string> {
  const resolveUser: UserResolver = deps.resolveUser ?? getRequestUser;
  const user = await resolveUser(req).catch(() => null);
  if (!user?.id) throw new Error('Unauthorized');

  const email = (user.email || '').trim().toLowerCase();
  if (!email.endsWith(PLATFORM_ADMIN_EMAIL_DOMAIN)) throw new Error('Forbidden');

  const admin = deps.admin ?? getSupabaseClient();
  if (!(await isPlatformAdmin(admin, user.id))) throw new Error('Forbidden');

  return user.id;
}
