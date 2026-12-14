import api from '@api/client';
import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { guardedUpdate } from './guardedUpdate';
import { readChoice, readId } from './editInput';

/**
 * `member_task_update`: move one teammate task between the stages the Team
 * board moves by hand (`boardItemsApi.moveTask`): open, in progress, done.
 * `done` stamps completed_at; leaving it clears it, exactly as the board does.
 * Reassigning, the due date and cancelling have no hand-edit form, so they are
 * UI gaps, not part of this tool.
 *
 * The hand-edit right is the `nonprofit_member_tasks` update policy: only the
 * task's assigner or assignee may change it. That is checked first for a clear
 * refusal, and the policy still decides the write itself.
 */

const STATUSES = ['open', 'in_progress', 'done'] as const;

export const MEMBER_TASK_COLUMNS: Readonly<Record<string, string>> = { status: 'status' };

const DENIED =
  'Only the person who posted this task or the person it is assigned to can move it, so nothing was changed.';

const fail = (message: string) => ({ success: false, data: null, message });

async function currentUserId(): Promise<string | null> {
  try {
    const auth = await api.supabase.auth.getUser();
    return auth.data.user?.id ?? null;
  } catch {
    return null;
  }
}

export const memberTaskUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  const taskId = readId(payload, 'task_id');
  if (!taskId) return fail('I need the task to move.');
  const status = readChoice(payload, 'status', 'Stage', STATUSES);
  if (status.kind === 'invalid') return fail(status.message);
  if (status.kind === 'absent') return fail('I need the stage to move the task to.');

  return guardedUpdate(payload, nonprofitId, {
    table: 'nonprofit_member_tasks',
    rowId: taskId,
    isOrgRow: false,
    readColumns: ['status', 'assigner_profile_id', 'assignee_profile_id'],
    columns: MEMBER_TASK_COLUMNS,
    patch: { status: status.value },
    extra: { completed_at: status.value === 'done' ? new Date().toISOString() : null },
    notFound: 'I could not find that task in your workspace.',
    denied: DENIED,
    success: 'The task is moved.',
    authorize: async (row) => {
      const me = await currentUserId();
      if (!me || (row.assigner_profile_id !== me && row.assignee_profile_id !== me)) return DENIED;
      // Waiting for approval is entered and left only through the approval gate.
      if (row.status === 'pending_approval') {
        return 'This task is waiting for approval, so it cannot be moved from here.';
      }
      return null;
    },
  });
};
