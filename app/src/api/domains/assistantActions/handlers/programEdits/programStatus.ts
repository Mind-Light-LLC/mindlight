/**
 * `program_set_status`: move one program between active, planning and paused,
 * the three choices the program status picker offers by hand, after a person
 * approves the from -> to card. Archiving is not a status the program pages
 * offer, so it is not offered here either. Written through `writeProgram`
 * (tenant-scoped read, stale refusal, manage-programs door).
 * No `any`, no em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { programName, writeProgram } from './programUpdate';
import { APPROVAL_REQUIRED, fail, isApproved, text } from './shared';

/** The status picker's choices (`DIRECTORY_STATUS_OPTIONS`). */
export const PROGRAM_STATUSES = ['active', 'planning', 'paused'] as const;

export const setProgramStatus: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const status = text(payload, 'status');
  if (!(PROGRAM_STATUSES as readonly string[]).includes(status)) {
    return fail(`The status must be one of: ${PROGRAM_STATUSES.join(', ')}.`);
  }
  const written = await writeProgram(payload, nonprofitId, { status }, { status: 'status' });
  if (!('saved' in written)) return written;
  return {
    success: true,
    data: written.saved,
    message: `**${programName(written.saved)}** is now **${status}**.`,
  };
};
