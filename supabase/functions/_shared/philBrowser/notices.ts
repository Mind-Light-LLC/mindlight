/**
 * Result notices for a browser task (cell G4), written to the person who
 * asked through the Phil notice path (`phil_notifications`, delivery by the
 * `phil_notify` job when PHIL_NOTIFY is on). Each notice says what happened in
 * codes and counts, never a value Phil typed or read and never a credential.
 * Pure. No `any`, no em dashes.
 */

import type { PortalRow, RefusalCode, RunnerStatus } from './types.ts';

export const NOTICE_LINK = '/dashboard?tab=home' as const;

export interface BrowserNotice {
  userId: string;
  sourceKind: 'work_item' | 'system';
  sourceId: string;
  dedupeKey: string;
  title: string;
  body: string;
  urgency: 'info' | 'action';
  linkPath: string;
}

const REFUSAL_TEXT: Record<RefusalCode, string> = {
  browser_jobs_disabled: 'Browser tasks are turned off.',
  invalid_payload: 'The task was missing what it needed.',
  site_not_found: 'That portal is not connected for your organization.',
  site_not_active: 'That portal connection is paused or retired.',
  portal_not_found: 'That portal is not in the catalog.',
  portal_terms_not_passed: 'That portal has not passed its terms review yet.',
  mode_above_site_ceiling: 'Your connection to that portal allows reading only.',
  mode_above_portal_ceiling: 'That portal allows reading only.',
  start_url_not_allowed: 'The page is not on that portal.',
  approval_not_found: 'The approval for this draft was not found.',
  approval_mismatch: 'The approval was for a different portal page.',
  approval_declined: 'The draft was not approved.',
  approval_invalid_field_map: 'The approved values could not be read.',
  approval_not_by_aor: 'A federal portal draft needs your AOR to approve it.',
  already_saved: 'This draft was already saved.',
  no_aor_route: 'No AOR is set up to approve federal portal drafts.',
  plan_limit_reached: 'Your plan has no browser tasks left for now.',
  credential_unavailable: 'The portal sign-in could not be read from the vault.',
  draft_receipt_unavailable: 'The draft could not be recorded, so nothing was typed.',
  runner_refused: 'The browser refused the task.',
};

const STATUS_TEXT: Record<RunnerStatus, string> = {
  done: 'finished',
  handoff: 'stopped for you',
  refused: 'was refused',
  error: 'hit an error',
  step_limit: 'ran out of steps',
};

const base = (userId: string, jobId: string, key: string) => ({
  userId,
  sourceKind: 'system' as const,
  sourceId: jobId,
  dedupeKey: `phil_browser:${jobId}:${key}`.slice(0, 200),
  linkPath: NOTICE_LINK,
});

export function refusalNotice(userId: string, jobId: string, code: RefusalCode): BrowserNotice {
  return {
    ...base(userId, jobId, `refused:${code}`),
    title: 'Phil could not run a portal task',
    body: REFUSAL_TEXT[code],
    urgency: 'info',
  };
}

export function awaitingApprovalNotice(
  userId: string,
  jobId: string,
  workItemId: string,
  portal: PortalRow,
): BrowserNotice {
  const who = portal.approver_role === 'aor' ? 'your AOR' : 'your grants lead';
  return {
    ...base(userId, jobId, 'awaiting_approval'),
    sourceKind: 'work_item',
    sourceId: workItemId,
    title: `A ${portal.display_name} draft waits for approval`.slice(0, 140),
    body: `Phil prepared the values for a draft. It waits for ${who} to check and approve them.`,
    urgency: 'info',
  };
}

export function resultNotice(input: {
  userId: string;
  jobId: string;
  portal: PortalRow;
  status: RunnerStatus | 'runner_unavailable';
  saved: boolean;
  candidates: number;
  handoffItemId: string | null;
}): BrowserNotice {
  const { portal } = input;
  const what =
    input.status === 'runner_unavailable' ? 'could not start' : STATUS_TEXT[input.status];
  const parts: string[] = [];
  if (input.saved) parts.push('A draft was saved. Open the portal and click Submit yourself.');
  if (input.candidates > 0) {
    parts.push(`${input.candidates} fact${input.candidates === 1 ? '' : 's'} to confirm.`);
  }
  if (input.handoffItemId) parts.push('It is ready for your click.');
  const needsYou = input.saved || input.handoffItemId !== null;
  return {
    ...base(input.userId, input.jobId, `result:${input.status}`),
    ...(input.handoffItemId
      ? { sourceKind: 'work_item' as const, sourceId: input.handoffItemId }
      : {}),
    title: `Phil's ${portal.display_name} task ${what}`.slice(0, 140),
    body: (parts.join(' ') || 'Nothing was saved.').slice(0, 1000),
    urgency: needsYou ? 'action' : 'info',
  };
}
