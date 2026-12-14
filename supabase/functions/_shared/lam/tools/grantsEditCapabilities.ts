/**
 * Grants edit capabilities (area cell PHIL-EDIT-GRANTS, 2026-11-25).
 *
 * Phil may STAGE an edit to a grant record a person can already edit by hand,
 * one tool per action so each card shows exactly one kind of change:
 *
 *   grant_application_set_status    the pipeline stage (Trail, Deadlines boards)
 *   grant_application_set_deadline  the org's own deadline, `reminder_date`
 *                                   (the Deadlines workbench edits it)
 *   grant_application_set_owner     who owns the application (AssigneeSelect)
 *   grant_application_update        amount awarded (Awards) and notes (Matches)
 *   grant_milestone_update          one milestone's fields and status
 *   grant_milestone_add             a new milestone on one application
 *
 * STAGE ONLY. Like the client-bridge capabilities, the Edge handler is a
 * fail-closed stub. The aware loop stages a `commits_on_approve` action, the
 * work-item bridge marks it `assistant_action` (the surface executor), and the
 * write runs in `src/api/domains/assistantActions/handlers/grantsEdit.ts` only
 * after a named approver approves the work item. That handler re-reads the row
 * scoped to the caller's org and refuses a stale approval.
 *
 * Not offered, because no screen edits them by hand (UI gaps, not tools): the
 * amount requested on an existing application, and the grant title and the
 * funder's published deadline, which live on the shared `grant_opportunities`
 * catalog row rather than on the org's application.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityHandler,
  ParameterDef,
} from '../../world-model/registry/types.ts';

/** Application statuses the Grants board writes and reads (no CHECK on the column). */
export const GRANT_APPLICATION_STATUSES = [
  'saved',
  'loi',
  'in_progress',
  'in_review',
  'submitted',
  'awarded',
  'declined',
  'dismissed',
] as const;

/** Milestone statuses, exactly `grant_application_milestones_status_check`. */
export const GRANT_MILESTONE_STATUSES = ['pending', 'in_progress', 'done', 'skipped'] as const;

const stagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This grant edit is staged for approval only. The write runs through the ' +
      'assistantActions handler after a person approves it; it is not executable ' +
      'from the Edge capability path.',
  });

const DATE = 'A calendar date as YYYY-MM-DD, or null to clear it.';
const APP_ID: ParameterDef = {
  type: 'string',
  description: 'The grant application id, from list_grant_applications.',
};
const STAGED =
  'Stages the change for approval and shows what it changes from and to. Never deletes anything.';

/** One staged-only grants write, scoped to the caller's workspace. */
function grantsWrite(
  name: string,
  description: string,
  properties: Record<string, ParameterDef>,
  required: string[],
  tags: string[],
): Capability {
  return {
    name,
    description: `${description} ${STAGED}`,
    access: 'write',
    scope: 'workspace',
    domain: 'grants',
    input: { type: 'object', properties, required },
    output: {
      type: 'object',
      description: 'Confirmation of what changed.',
      fields: { id: { type: 'string' }, message: { type: 'string' } },
    },
    preconditions: { requiresAuth: true },
    handler: stagedOnly,
    tags: ['grants', ...tags],
  };
}

export const grantApplicationSetStatus = grantsWrite(
  'grant_application_set_status',
  'Use when a workspace user asks to move a grant application to another stage: "mark the ' +
    'Hewlett grant submitted", "move Ford to drafting", "we were declined by Packard", ' +
    '"pass on the Irvine grant". To record a new award with its funding, use ' +
    'record_awarded_grant instead.',
  {
    application_id: APP_ID,
    status: {
      type: 'string',
      enum: [...GRANT_APPLICATION_STATUSES],
      description:
        'saved (researching), loi, in_progress (drafting), in_review, submitted, awarded, ' +
        'declined, dismissed (passed on).',
    },
  },
  ['application_id', 'status'],
  ['stage'],
);

export const grantApplicationSetDeadline = grantsWrite(
  'grant_application_set_deadline',
  'Use when a workspace user asks to change or clear their own deadline for one grant ' +
    'application: "move the Ford application deadline to March 1", "push the Hewlett ' +
    'deadline a week".',
  {
    application_id: APP_ID,
    reminder_date: { type: 'string', description: `The organization's deadline. ${DATE}` },
  },
  ['application_id', 'reminder_date'],
  ['deadline'],
);

export const grantApplicationSetOwner = grantsWrite(
  'grant_application_set_owner',
  'Use when a workspace user asks who should own one grant application: "assign the ' +
    'Packard grant to Maria", "unassign the Ford application".',
  {
    application_id: APP_ID,
    assignee_id: {
      type: 'string',
      description: 'The team member id (nonprofit_team id) who owns it. Null unassigns.',
    },
  },
  ['application_id', 'assignee_id'],
  ['owner'],
);

export const grantApplicationUpdate = grantsWrite(
  'grant_application_update',
  'Use when a workspace user asks to correct the amount a funder awarded on an existing ' +
    'grant application, or to change its notes: "the Hewlett award was 45000, not 40000", ' +
    '"add a note to the Irvine application". Pass ONLY the fields that change. For the ' +
    'stage, deadline or owner use the matching grant_application_set tool.',
  {
    application_id: APP_ID,
    amount_awarded: {
      type: 'number',
      description: 'Amount the funder awarded, in US dollars. Null clears it.',
    },
    notes: { type: 'string', description: 'The full new notes text for this application.' },
  },
  ['application_id'],
  ['edit'],
);

const MILESTONE_FIELDS: Record<string, ParameterDef> = {
  title: { type: 'string', description: 'Short milestone name.' },
  description: { type: 'string', description: 'Milestone notes. Null clears them.' },
  due_date: { type: 'string', description: `When the milestone is due. ${DATE}` },
  owner_profile_id: {
    type: 'string',
    description: 'Profile id of the teammate who owns it. Null unassigns.',
  },
};

export const grantMilestoneUpdate = grantsWrite(
  'grant_milestone_update',
  'Use when a workspace user asks to change an existing milestone on a grant application: ' +
    '"push the budget draft milestone to Friday", "mark the narrative milestone done", ' +
    '"give the board letter milestone to Sam", "skip the site visit milestone". Pass ONLY ' +
    'the fields that change. A milestone is set aside with status skipped.',
  {
    milestone_id: { type: 'string', description: 'The milestone id.' },
    ...MILESTONE_FIELDS,
    status: {
      type: 'string',
      enum: [...GRANT_MILESTONE_STATUSES],
      description: 'pending (not started), in_progress, done, or skipped (set aside).',
    },
  },
  ['milestone_id'],
  ['milestones', 'edit'],
);

export const grantMilestoneAdd = grantsWrite(
  'grant_milestone_add',
  'Use when a workspace user asks to add a milestone or step to one grant application: ' +
    '"add a milestone to send the board letter by June 2 on the Ford grant". Do NOT use it ' +
    'to change an existing milestone (use grant_milestone_update).',
  { application_id: APP_ID, ...MILESTONE_FIELDS },
  ['application_id', 'title'],
  ['milestones'],
);
