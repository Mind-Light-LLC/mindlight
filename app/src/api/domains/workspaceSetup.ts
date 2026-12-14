import api from '@api/client';
import type {
  WorkspaceSetupChannel,
  WorkspaceSetupRow,
  WorkspaceSetupStatus,
} from './workspaceSetupTypes';

export interface WorkspaceSetupAssignment {
  assigned_to_profile_id: string | null;
  due_at: string | null;
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * ===========================================================================
 * WORKSPACE SETUP DOMAIN API
 * ===========================================================================
 *
 * Reads and writes the setup ladder (`public.workspace_setup`). Rows are seeded
 * server-side by the trigger on `nonprofits` insert, so nothing here creates a
 * ladder: an org that somehow has none reads as an empty list, which the caller
 * renders as "no setup to do" rather than inventing steps client-side.
 *
 * Every method returns the `{ data, error }` or `{ error }` envelope and NEVER
 * throws, per the client contract. Callers must destructure `error`: a bare
 * `await` on a rejected write returns a well-formed object with a null payload,
 * which is how a failed save becomes a success toast.
 */
export const workspaceSetupApi = {
  /** The org's ladder, in presentation order. Empty array on error, never a throw. */
  listSteps: async (
    nonprofitId: string,
  ): Promise<{ data: WorkspaceSetupRow[]; error: Error | null }> => {
    try {
      const { data, error } = await api.list(
        'workspace_setup',
        { nonprofit_id: nonprofitId },
        { orderBy: 'sort_index', ascending: true },
      );
      return { data: (data ?? []) as WorkspaceSetupRow[], error: error ? toError(error) : null };
    } catch (err) {
      return { data: [], error: toError(err) };
    }
  },

  /**
   * Move one step to a new state. Scoped by `nonprofit_id` as well as `step_key`
   * so a malformed call cannot touch another org's ladder even before RLS
   * refuses it: the filter is the first boundary, the policy is the real one.
   *
   * `completed_at` is set here rather than by a trigger because 'skipped' is
   * also terminal and should not read as a completion time.
   *
   * `completed_via` is recorded on 'done' so the other channel can say who
   * finished the step and where. Every caller of this browser API is the web,
   * so the default is 'web'; Phil's iMessage handler writes 'imessage' through
   * its own Edge path, never through here.
   *
   * `evidenceRef` optionally records a structured reference (`evidence_ref`) to
   * the workspace record proving completion.
   */
  setStepStatus: async (params: {
    nonprofitId: string;
    stepKey: string;
    status: WorkspaceSetupStatus;
    detail?: Record<string, unknown>;
    completedVia?: WorkspaceSetupChannel;
    evidenceRef?: Record<string, unknown> | null;
  }): Promise<{ error: Error | null }> => {
    try {
      const payload: Record<string, unknown> = { status: params.status };
      if (params.status === 'done') {
        payload.completed_at = new Date().toISOString();
        payload.completed_via = params.completedVia ?? 'web';
      }
      if (params.detail) payload.detail = params.detail;
      if (params.evidenceRef !== undefined) payload.evidence_ref = params.evidenceRef;

      const { error } = await api.updateWhere(
        'workspace_setup',
        { nonprofit_id: params.nonprofitId, step_key: params.stepKey },
        payload,
      );
      return { error: error ? toError(error) : null };
    } catch (err) {
      return { error: toError(err) };
    }
  },

  /**
   * Assign (or unassign when `assignedToProfileId` is null) a setup step to a
   * team member seat (`public.profiles.id`), optionally setting `due_at`.
   */
  assignStep: async (params: {
    nonprofitId: string;
    stepKey: string;
    assignedToProfileId: string | null;
    dueAt?: string | null;
  }): Promise<{ data: WorkspaceSetupAssignment | null; error: Error | null }> => {
    try {
      const assignedTo = params.assignedToProfileId ?? null;
      const dueAt = params.dueAt ?? null;
      const { error } = await api.updateWhere(
        'workspace_setup',
        { nonprofit_id: params.nonprofitId, step_key: params.stepKey },
        {
          assigned_to_profile_id: assignedTo,
          due_at: dueAt,
        },
      );
      if (error) {
        return { data: null, error: toError(error) };
      }
      return {
        data: { assigned_to_profile_id: assignedTo, due_at: dueAt },
        error: null,
      };
    } catch (err) {
      return { data: null, error: toError(err) };
    }
  },

  /**
   * Hand a credential step to whoever actually holds the key, and park it.
   *
   * Recording the address is what lets Phil say "still waiting on Marcus"
   * instead of re-asking the person who already told him they cannot do it.
   * This only marks the step; sending the scoped authorization link is a
   * separate, server-owned concern and is not wired yet.
   */
  delegateStep: async (params: {
    nonprofitId: string;
    stepKey: string;
    email: string;
  }): Promise<{ error: Error | null }> => {
    try {
      const { error } = await api.updateWhere(
        'workspace_setup',
        { nonprofit_id: params.nonprofitId, step_key: params.stepKey },
        {
          status: 'waiting',
          delegated_to_email: params.email,
          delegated_at: new Date().toISOString(),
        },
      );
      return { error: error ? toError(error) : null };
    } catch (err) {
      return { error: toError(err) };
    }
  },
};

export default workspaceSetupApi;
