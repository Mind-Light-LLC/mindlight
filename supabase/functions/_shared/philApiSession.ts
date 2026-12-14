/**
 * Shared Phil Edge auth context - used by `phil-ops` governance + platform actions.
 */
import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getRequestSupabaseClient, getRequestUser, getSupabaseClient } from './domainRouter.ts';
import { requireOperatorAccess } from './philEnterprise.ts';

export type AuthenticatedActor = {
  requestSupabase: SupabaseClient;
  serviceSupabase: SupabaseClient;
  user: { id: string; email?: string | null };
  membership: any;
};

export const getAuthenticatedActor = async (
  req: Request,
  nonprofitId: string,
  minimumRole: 'viewer' | 'operator' | 'approver' | 'admin' | 'owner' = 'viewer',
): Promise<AuthenticatedActor> => {
  const requestSupabase = getRequestSupabaseClient(req);
  const user = await getRequestUser(req);

  if (!user) {
    throw new Error('Unauthorized');
  }

  const membership = await requireOperatorAccess(nonprofitId, user.id, minimumRole);
  return {
    requestSupabase,
    serviceSupabase: getSupabaseClient(),
    user,
    membership,
  };
};

export const getAuthenticatedUserOnly = async (req: Request) => {
  const requestSupabase = getRequestSupabaseClient(req);
  const user = await getRequestUser(req);

  if (!user) {
    throw new Error('Unauthorized');
  }

  return {
    requestSupabase,
    serviceSupabase: getSupabaseClient(),
    user,
  };
};
