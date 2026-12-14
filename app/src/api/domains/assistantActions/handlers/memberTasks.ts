import api from '@api/client';
import type { AssistantActionHandler } from '../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const orgPeopleEdits = () => import('./orgPeopleEdits');

/**
 * Governed write handler for employee-to-employee task posting.
 *
 * `member-task-assign` is a WRITE_ACTION, so `assistantActions.execute` drafts a
 * `phil_work_items` row (pending approval, audited) and does NOT run this handler
 * inline. This body runs only when that work item is approved and executed, and
 * it performs the single `nonprofit_member_tasks` INSERT. The assigner is the
 * authenticated executor (`auth.uid()`), which the RLS insert policy also
 * enforces; in the common self-routed path the executor is the poster. The row
 * is written under the user session (RLS scoped), never the service role.
 */

interface MemberTaskInsertClient {
  from(table: string): {
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
}

export const memberTaskHandlers: Record<string, AssistantActionHandler> = {
  'member-task-assign': async (payload, nonprofitId) => {
    const assigneeProfileId =
      typeof payload.assignee_profile_id === 'string' ? payload.assignee_profile_id.trim() : '';
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    const body = typeof payload.body === 'string' ? payload.body.trim() : '';
    const workItemId = typeof payload.work_item_id === 'string' ? payload.work_item_id : null;

    if (!assigneeProfileId) {
      return { success: false, data: null, message: 'I need a teammate to assign this task to.' };
    }
    if (!title) {
      return { success: false, data: null, message: 'I need a short title for the task.' };
    }

    const auth = await api.supabase.auth.getUser();
    const assignerProfileId = auth.data.user?.id ?? null;
    if (!assignerProfileId) {
      return { success: false, data: null, message: 'You need to be signed in to post a task.' };
    }

    const client = api.supabase as unknown as MemberTaskInsertClient;
    const res = await client
      .from('nonprofit_member_tasks')
      .insert({
        nonprofit_id: nonprofitId,
        assigner_profile_id: assignerProfileId,
        assignee_profile_id: assigneeProfileId,
        title,
        body: body || null,
        status: 'open',
        source: 'teammate',
        work_item_id: workItemId,
      })
      .select('id')
      .single();

    if (res.error) {
      return {
        success: false,
        data: null,
        message: `Could not post the task: ${res.error.message}`,
      };
    }
    return { success: true, data: res.data, message: 'Task posted to your teammate.' };
  },

  // Phil's approved move of an existing task between board stages (run after approval only).
  member_task_update: async (payload, nonprofitId) =>
    (await orgPeopleEdits()).memberTaskUpdate(payload, nonprofitId),
};
