/**
 * Org activity domain: typed client for the phil-ops `org-activity-list` /
 * `org-activity-detail` actions (the Knowledge Hub audit feed).
 *
 * Request and response shapes are mirrored from
 * `supabase/functions/_shared/philOrgActivityFeed.ts` on purpose; Edge (Deno)
 * types are never imported into src/ (different runtime). This module is fully
 * typed end to end; it deliberately does NOT extend `intelligenceApiPart4.ts`
 * and carries no `Record<string, unknown>` payload shapes.
 */
import { invokePhilAction } from './intelligence/philInvoke';

export type OrgActivityJson =
  null | boolean | number | string | OrgActivityJson[] | { [key: string]: OrgActivityJson };

export type OrgActivityCursor = { g: string | null; a: string | null };

export interface OrgActivityListBody {
  nonprofitId: string;
  /** Page size; server default 30, max 50. */
  limit?: number;
  cursor?: OrgActivityCursor | null;
  /** `mine` scopes to rows the caller acted on. */
  scope?: 'all' | 'mine';
  /** Pending filter: governance rows whose linked work item awaits approval. */
  pendingOnly?: boolean;
}

export interface OrgActivityActor {
  profileId: string | null;
  teamMemberId: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  role: string | null;
}

export interface OrgActivityRow {
  id: string;
  source: 'governance' | 'audit' | 'trail';
  occurredAt: string;
  actionName: string;
  targetType: string | null;
  targetId: string | null;
  status: string | null;
  capabilityKey: string | null;
  /** null means agent/system attribution (render Phil identity). */
  actor: OrgActivityActor | null;
  isAgent: boolean;
  actorKind?: string | null;
  details?: { [key: string]: OrgActivityJson };
}

export interface OrgActivityListResult {
  rows: OrgActivityRow[];
  nextCursor: OrgActivityCursor | null;
}

export interface OrgActivityDetailBody {
  nonprofitId: string;
  source: 'governance' | 'audit' | 'trail';
  id: string;
}

export type OrgActivityOutput =
  | {
      kind: 'work_item';
      title: string;
      status: string;
      resolutionNote: string | null;
      executedResult: OrgActivityJson | null;
      approvedBy: string | null;
      executedAt: string | null;
      description: string | null;
    }
  | {
      kind: 'audit_diff';
      originalData: OrgActivityJson | null;
      proposedData: OrgActivityJson | null;
      auditDecision: string | null;
    }
  | { kind: 'none' };

export interface OrgActivityDetailResult {
  row: OrgActivityRow;
  output: OrgActivityOutput;
}

export type OrgActivityResult<T> = { data: T | null; error: Error | null };

function toError(error: unknown): Error | null {
  if (!error) return null;
  if (error instanceof Error) return error;
  const message =
    typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error);
  return new Error(message);
}

function normalizeListResult(data: unknown): OrgActivityListResult {
  const raw = (data ?? {}) as { rows?: unknown; nextCursor?: unknown };
  return {
    rows: Array.isArray(raw.rows) ? (raw.rows as OrgActivityRow[]) : [],
    nextCursor: (raw.nextCursor ?? null) as OrgActivityCursor | null,
  };
}

export const orgActivityApi = {
  async listOrgActivity(
    input: OrgActivityListBody,
  ): Promise<OrgActivityResult<OrgActivityListResult>> {
    const result = await invokePhilAction('org-activity-list', {
      nonprofitId: input.nonprofitId,
      limit: input.limit ?? undefined,
      cursor: input.cursor ?? null,
      scope: input.scope ?? 'all',
      pendingOnly: input.pendingOnly ?? false,
    });
    if (result.error) return { data: null, error: toError(result.error) };
    return { data: normalizeListResult(result.data), error: null };
  },

  async getOrgActivityDetail(
    input: OrgActivityDetailBody,
  ): Promise<OrgActivityResult<OrgActivityDetailResult>> {
    const result = await invokePhilAction('org-activity-detail', {
      nonprofitId: input.nonprofitId,
      source: input.source,
      id: input.id,
    });
    if (result.error) return { data: null, error: toError(result.error) };
    const raw = (result.data ?? null) as OrgActivityDetailResult | null;
    if (!raw || typeof raw !== 'object' || !('row' in raw)) {
      return { data: null, error: new Error('Malformed activity detail response.') };
    }
    return { data: raw, error: null };
  },
};
