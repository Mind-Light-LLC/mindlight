import api from '@api/client';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';

/**
 * Minimal client transport for the phil-v3 `grant_approval` action (Grants Wave E3).
 *
 * Mirrors the `api.invoke('phil-v3', { action, ...payload })` convention already used
 * by `philV3Chat` in `intelligenceApiPart1.ts`: the flat payload fields are spread
 * onto the request body next to `action: 'grant_approval'`, matching the flat Edge
 * body shape (`PhilV3GrantApprovalBody`). The Edge action sources `actor_id` from the
 * JWT, so this transport never carries an actor field.
 *
 * The payload TYPE is single-sourced in the Phil LAM
 * (`src/features/phil/lam/schema/taskActionTypes.ts`) and re-exported via
 * `@/features/phil`. This module lives in `src/api` and MUST NOT deep-import
 * `src/features` (structure contract Rule 3), so it declares a LOCAL structural
 * payload type here; the grants feature builds the LAM-typed payload and passes it
 * (the two are structurally assignable and kept in sync by the LAM validator + the
 * shared reviewer-role / decision unions). No `any`, no em dashes.
 */

/** Local structural mirror of the LAM `GrantApprovalActionPayload` (Rule 3: no feature import). */
export interface CommitGrantApprovalPayload {
  applicationId: string;
  nonprofitId: string;
  reviewerRole: string;
  decision: string;
  note?: string;
}

export interface CommitGrantApprovalResult {
  data: unknown;
  error: Error | null;
}

/**
 * POST one `grant_approval` sign-off to `phil-v3`. Returns the raw invoke result
 * (`{ data, error }`); the caller surfaces the error to the reviewer and does NOT
 * fall back to the direct E1 insert (no silent dual-write).
 */
export async function commitGrantApproval(
  payload: CommitGrantApprovalPayload,
): Promise<CommitGrantApprovalResult> {
  const result = await api.invoke(PHIL_SUPABASE_FUNCTION, {
    action: 'grant_approval',
    applicationId: payload.applicationId,
    nonprofitId: payload.nonprofitId,
    reviewerRole: payload.reviewerRole,
    decision: payload.decision,
    // Only forward note when set, so an empty note is unchanged (maps to null server-side).
    ...(payload.note ? { note: payload.note } : {}),
  });
  return { data: result.data, error: (result.error as Error | null) ?? null };
}
