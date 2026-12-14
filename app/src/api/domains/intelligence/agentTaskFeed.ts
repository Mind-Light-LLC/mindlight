import { supabase } from '@lib/supabaseClient';
import type { Database } from '../../../types/supabase';

/**
 * Read-only feed for the workspace Tasks/Approvals surface: the durable
 * agent-task records (`phil_work_items` approvals and `phil_jobs` runs)
 * scoped to one nonprofit.
 *
 * RLS does the team scoping; these reads add nothing beyond nonprofit and
 * status filters and never write. Errors return typed (never swallowed) so
 * the surface can render a real error state instead of a silent empty list.
 * Decisions on work items stay on the existing governed
 * `assistantActions.executeWorkItem` / `rejectWorkItem` path; this module is
 * strictly the read side.
 */

export type PhilWorkItemRow = Database['public']['Tables']['phil_work_items']['Row'];
export type PhilJobRow = Database['public']['Tables']['phil_jobs']['Row'];

/**
 * Work-item statuses the ledger surfaces. `draft` is pre-approval scratch
 * (not yet a task) and deliberately stays out.
 */
export const AGENT_WORK_ITEM_STATUSES = [
  'pending_approval',
  'approved',
  'executing',
  'executed',
  'rejected',
  'cancelled',
] as const;

const WORK_ITEM_LIMIT = 100;
const JOB_LIMIT = 50;

export interface AgentTaskFeedResult<TRow> {
  data: TRow[];
  error: Error | null;
  /**
   * The organization's logical clock when the rows were read (the org clock,
   * docs/engineering/ADR_ORG_CLOCK.md), through the member grant on
   * `org_clock_current`. Lets a card say "n changes since Phil proposed this"
   * and hand the same number back on approve as what its screen reflected.
   * `null` when unknown; absent on feeds that do not carry it.
   */
  orgClock?: number | null;
}

/** A bigint arrives from PostgREST as a number or a numeric string. */
function parseClock(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) return Number(value);
  return null;
}

function toError(error: { message?: string } | null, fallback: string): Error {
  return new Error(error?.message?.trim() || fallback);
}

/**
 * The caller's own `nonprofit_team.id` in this workspace, or null.
 *
 * WHY A SEPARATE READ. `phil_work_items.approval_route.approverTeamMemberId` is
 * a `nonprofit_team.id`, while `phil_work_items.assigned_to` is a `profiles.id`
 * (both confirmed by foreign key). Deciding whether an approval is routed to the
 * viewer means comparing team-member ids, so the viewer's team-member id has to
 * be resolved first. Comparing the wrong pair fails SILENTLY, as an empty
 * result, which is why this is its own named read rather than an inline join.
 *
 * `status = 'active'` is required, matching `loadActiveMemberRole` in
 * `assistantActionMetadata`: a deactivated member must not keep collecting
 * approvals routed to them before they were removed.
 *
 * Fails soft to null. A null viewer means nothing is labelled "yours", which is
 * the honest degradation: the org queue still renders, it just makes no claim
 * about whose turn it is.
 */
export async function loadViewerTeamMemberId(nonprofitId: string): Promise<string | null> {
  try {
    if (!nonprofitId) return null;
    const auth = supabase?.auth;
    let profileId: string | null = null;
    if (typeof auth?.getSession === 'function') {
      const { data: sessionData, error: sessionError } = await auth.getSession();
      if (sessionError) return null;
      profileId = sessionData?.session?.user?.id ?? null;
    } else if (typeof auth?.getUser === 'function') {
      const { data: authData, error: authError } = await auth.getUser();
      if (authError) return null;
      profileId = authData?.user?.id ?? null;
    }
    if (!profileId) return null;
    const { data, error } = await supabase
      .from('nonprofit_team')
      .select('id')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', profileId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return typeof data.id === 'string' && data.id ? data.id : null;
  } catch {
    return null;
  }
}

export const agentTaskFeed = {
  /** Recent-first governed work items in the surfaced statuses, capped at 100. */
  listAgentWorkItems: async (
    nonprofitId: string,
    opts: { limit?: number } = {},
  ): Promise<AgentTaskFeedResult<PhilWorkItemRow>> => {
    const limit = Math.min(Math.max(opts.limit ?? WORK_ITEM_LIMIT, 1), WORK_ITEM_LIMIT);
    const { data, error } = await supabase
      .from('phil_work_items')
      .select('*')
      .eq('nonprofit_id', nonprofitId)
      .in('status', [...AGENT_WORK_ITEM_STATUSES])
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) {
      return { data: [], error: toError(error, 'Could not load agent work items.') };
    }
    // The org clock at read time, fail-soft: a failed clock read costs the
    // "changes since" count, never the list.
    let orgClock: number | null = null;
    try {
      const clock = await supabase.rpc('org_clock_current', { p_nonprofit_id: nonprofitId });
      orgClock = clock.error ? null : parseClock(clock.data);
    } catch {
      orgClock = null;
    }
    return { data: (data ?? []) as PhilWorkItemRow[], error: null, orgClock };
  },

  /** Recent-first server-orchestrated Phil jobs (all statuses), capped at 50. */
  listAgentJobs: async (
    nonprofitId: string,
    opts: { limit?: number } = {},
  ): Promise<AgentTaskFeedResult<PhilJobRow>> => {
    const limit = Math.min(Math.max(opts.limit ?? JOB_LIMIT, 1), JOB_LIMIT);
    const { data, error } = await supabase
      .from('phil_jobs')
      .select('*')
      .eq('nonprofit_id', nonprofitId)
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) {
      return { data: [], error: toError(error, 'Could not load agent jobs.') };
    }
    return { data: (data ?? []) as PhilJobRow[], error: null };
  },
};
