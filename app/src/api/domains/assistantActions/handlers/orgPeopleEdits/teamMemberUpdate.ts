import api from '@api/client';
import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { guardedUpdate } from './guardedUpdate';
import { readChoice, readId } from './editInput';

/**
 * `team_member_update`: one team member's active status, the toggle on the Team
 * directory's member card. Job title is not here: no form edits another
 * member's title. Role, permissions and removal stay with a person. The
 * hand-edit right is `public.can_manage_nonprofit_team_member`, the very
 * function the `nonprofit_team` update policy calls: leadership tier, strictly
 * senior to the member, and never your own row. It is asked first for a clear
 * refusal, and the policy still decides the write itself.
 */

const STATUSES = ['active', 'inactive'] as const;

export const TEAM_MEMBER_COLUMNS: Readonly<Record<string, string>> = { status: 'status' };

const DENIED =
  'You cannot edit this team member, so nothing was changed. Only leadership can change a ' +
  'more junior teammate, and nobody can change their own row this way.';

async function mayManage(
  nonprofitId: string,
  row: Record<string, unknown>,
): Promise<string | null> {
  try {
    const { data, error } = await api.rpc('can_manage_nonprofit_team_member', {
      target_nonprofit_id: nonprofitId,
      target_profile_id: typeof row.profile_id === 'string' ? row.profile_id : null,
      target_role: typeof row.role === 'string' ? row.role : null,
    });
    return !error && data === true ? null : DENIED;
  } catch {
    return DENIED;
  }
}

export const teamMemberUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  const memberId = readId(payload, 'member_id');
  if (!memberId)
    return { success: false, data: null, message: 'I need the team member to change.' };

  const status = readChoice(payload, 'status', 'Status', STATUSES);
  if (status.kind === 'invalid') return { success: false, data: null, message: status.message };
  if (status.kind === 'absent')
    return { success: false, data: null, message: 'I need the new status.' };
  const patch = { status: status.value };

  return guardedUpdate(payload, nonprofitId, {
    table: 'nonprofit_team',
    rowId: memberId,
    isOrgRow: false,
    readColumns: ['status', 'profile_id', 'role'],
    columns: TEAM_MEMBER_COLUMNS,
    patch,
    notFound: 'I could not find that team member in your workspace.',
    denied: DENIED,
    success: 'The team member is updated.',
    authorize: async (row) => {
      // An open invitation becomes active only when the person accepts it.
      if (row.status === 'pending') {
        return 'They have not accepted their invitation yet, so their status cannot be changed.';
      }
      return mayManage(nonprofitId, row);
    },
  });
};
