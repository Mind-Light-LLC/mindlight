import api from '@api/client';
import { supabase } from '@lib/supabaseClient';
import { queryNonprofitPublicFirst } from './nonprofitPublicColumns';
import type { Database } from '@/types/supabase';

type Tables = Database['public']['Tables'];
type NonprofitInsert = Tables['nonprofits']['Insert'];

export type NonprofitIntakeJoiningOrg = {
  id: string;
  name: string;
  logo_url: string | null;
};

export type NonprofitIntakeInvitation = {
  email: string;
  role: string;
  proposed_position: string | null;
  nonprofit: NonprofitIntakeJoiningOrg | null;
};

export type NonprofitIntakeSubmission = Pick<
  NonprofitInsert,
  | 'id'
  | 'name'
  | 'category'
  | 'description'
  | 'location'
  | 'website_url'
  | 'video_url'
  | 'issue'
  | 'solution'
  | 'latitude'
  | 'longitude'
  | 'owner_id'
  | 'status'
  | 'random_weight'
>;

export type AcceptNonprofitTeamJoinParams = {
  nonprofitId: string;
  profileId: string;
  jobTitle: string;
  role: string;
  inviteToken: string | null;
  proposedPosition?: string | null;
};

type ApiResult<T> = {
  data: T;
  error: Error | null;
};

function normalizeError(error: unknown): Error | null {
  if (!error) return null;
  if (error instanceof Error) return error;
  // PostgREST failures resolve as plain { message, code, ... } objects, not
  // Error instances; surface the message instead of "[object Object]".
  const message = (error as { message?: unknown }).message;
  return new Error(typeof message === 'string' && message ? message : String(error));
}

function coerceJoiningOrg(value: unknown): NonprofitIntakeJoiningOrg | null {
  const row = value as Partial<NonprofitIntakeJoiningOrg> | null;
  if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') return null;
  return {
    id: row.id,
    name: row.name,
    logo_url: typeof row.logo_url === 'string' ? row.logo_url : null,
  };
}

function coerceInvitation(value: unknown): NonprofitIntakeInvitation | null {
  const row = value as Partial<NonprofitIntakeInvitation> | null;
  if (!row || typeof row.email !== 'string' || typeof row.role !== 'string') return null;
  return {
    email: row.email,
    role: row.role,
    proposed_position: typeof row.proposed_position === 'string' ? row.proposed_position : null,
    nonprofit: coerceJoiningOrg(row.nonprofit),
  };
}

export const nonprofitIntakeApi = {
  async getCurrentAccessToken(): Promise<string | null> {
    const {
      data: { session },
    } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
    return session?.access_token ?? null;
  },

  async getPendingInvitation(token: string): Promise<ApiResult<NonprofitIntakeInvitation | null>> {
    const { data, error } = await api.query('nonprofit_invitations', (q) =>
      q
        .select('*, nonprofit:nonprofit_id(id, name, logo_url)')
        .eq('token', token)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .maybeSingle(),
    );

    return { data: coerceInvitation(data), error: normalizeError(error) };
  },

  async getJoiningOrganization(
    orgId: string,
  ): Promise<ApiResult<NonprofitIntakeJoiningOrg | null>> {
    // Projection first: after the signed-in narrowing the base table hides another
    // org from a pending joiner. Base second: a pending_review org is not in the view.
    const { data, error } = await queryNonprofitPublicFirst((q) =>
      q.select('id, name, logo_url').eq('id', orgId).maybeSingle(),
    );

    return { data: coerceJoiningOrg(data), error: normalizeError(error) };
  },

  async nonprofitIdExists(id: string): Promise<ApiResult<boolean>> {
    const { data, error } = await queryNonprofitPublicFirst((q) =>
      q.select('id').eq('id', id).maybeSingle(),
    );
    const row = data as { id?: unknown } | null;

    return { data: Boolean(row && typeof row.id === 'string'), error: normalizeError(error) };
  },

  async createSubmission(submission: NonprofitIntakeSubmission): Promise<ApiResult<null>> {
    const { error } = await api.create('nonprofits', submission);
    return { data: null, error: normalizeError(error) };
  },

  /**
   * Accept a team invitation. Acceptance MUST go through the SECURITY DEFINER
   * RPC: RLS on nonprofit_team intentionally forbids self-inserts, so a
   * client-side insert can never work here. The RPC validates token + email +
   * expiry, creates/reactivates the team row with role-template capabilities,
   * marks the invitation accepted, and writes the audit row atomically.
   */
  async acceptTeamJoin(params: AcceptNonprofitTeamJoinParams): Promise<ApiResult<null>> {
    if (!params.inviteToken) {
      return {
        data: null,
        error: new Error(
          'An invitation is required to join this organization. Ask a team admin to send you an invite.',
        ),
      };
    }

    const { error } = await api.rpc('accept_team_invitation', {
      p_token: params.inviteToken,
      p_job_title: params.jobTitle || null,
    });

    return { data: null, error: normalizeError(error) };
  },
};
