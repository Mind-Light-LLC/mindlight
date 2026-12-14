/**
 * Organization and people edit capabilities (area cell PHIL-EDIT-ORG-PEOPLE, 2026-11-25).
 *
 * Phil may STAGE an edit to a record a person can already edit by hand:
 *
 *   org_profile_update   plain fields of the organization record (`nonprofits`)
 *                        that the Giving Map public profile editor edits by hand.
 *                        The Settings identity and Report standards fields are not
 *                        here: Settings is not a write surface (founder decision
 *                        2026-07-28).
 *   team_member_update   one team member's active status (`nonprofit_team`),
 *                        the toggle on the Team directory's member card
 *   member_task_update   move one teammate task (`nonprofit_member_tasks`)
 *                        between the Team board's stages: open, in progress, done
 *
 * STAGE ONLY. The Edge handler is a fail-closed stub. The aware loop stages a
 * `commits_on_approve` action, the work-item bridge marks it `assistant_action`
 * (the surface executor), and the write runs in
 * `src/api/domains/assistantActions/handlers/orgPeopleEdits/` only after a person
 * approves the work item. That handler re-reads the row scoped to the caller's
 * org, refuses a stale approval, and writes under the approver's own session, so
 * the table's row policy decides whether they may edit it by hand.
 *
 * Out of scope on purpose (they stay "take you there"): role and permission
 * changes, removing a team member, the logo, billing, payouts and Phil autonomy.
 * UI gaps, so not tools: another member's job title (the Team page shows the
 * person's own profile title; no form edits theirs), and a task's assignee, due
 * date or cancel (the board only moves stages).
 * Mission, pillars, aspirations and voice already stage through `stage_mission_edit`.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from '../../../world-model/registry/types.ts';

/** Text columns of `nonprofits` the Giving Map profile editor edits, with what each means. */
export const ORG_PROFILE_TEXT_FIELDS = {
  name: 'The organization name. Never blank.',
  tagline: 'One-line tagline on the public profile.',
  map_sidebar_summary: 'Short description shown on the Giving Map and public profile.',
  service_geography: 'Where the organization serves, in words (for example "Fresno County").',
  website_url: 'Website address, starting with https://.',
  facebook_url: 'Facebook page link.',
  instagram_url: 'Instagram profile link.',
  linkedin_url: 'LinkedIn page link.',
  twitter_url: 'X (Twitter) profile link.',
  video_url: 'The organization film, as a YouTube or Vimeo link.',
} as const;

/** Statuses a person sets on a team member by hand (pending is an open invitation). */
export const TEAM_MEMBER_STATUSES = ['active', 'inactive'] as const;

/** The stages the Team board moves a task between by hand (`BOARD_TASK_MOVES`). */
export const MEMBER_TASK_STATUSES = ['open', 'in_progress', 'done'] as const;

const stagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This edit is staged for approval only. The write runs through the ' +
      'assistantActions handler after a person approves it; it is not executable ' +
      'from the Edge capability path.',
  });

const ONLY_CHANGES = 'Pass ONLY the fields that change.';
const NO_DELETE = 'There is no delete.';

function textProperties(): Record<string, { type: 'string'; description: string }> {
  const out: Record<string, { type: 'string'; description: string }> = {};
  for (const [key, description] of Object.entries(ORG_PROFILE_TEXT_FIELDS)) {
    out[key] = { type: 'string', description: `${description} Null clears it.` };
  }
  return out;
}

export const orgProfileUpdate: Capability = {
  name: 'org_profile_update',
  description:
    "Use when a workspace user asks to change their own organization's profile details: " +
    '"change our organization name to Bright Futures Collective", "update our public ' +
    'profile tagline", "set our website to https://example.org", "change where we serve ' +
    'to Fresno County", "update our Instagram link". Stages the change for approval and shows what each field changes from and ' +
    `to. ${ONLY_CHANGES} The organization is always the user's own; there is no id to ` +
    'pass. Not for the mission statement, pillars, aspirations or voice (use ' +
    'stage_mission_edit), contact details, executive director or mailing address (a ' +
    'person edits those in Settings), the logo, billing, payouts or Map visibility. ' +
    NO_DELETE,
  access: 'write',
  scope: 'workspace',
  domain: 'general',
  input: { type: 'object', properties: textProperties(), required: [] },
  output: {
    type: 'object',
    description: 'Confirmation of the profile fields changed.',
    fields: { nonprofitId: { type: 'string' }, message: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['settings', 'organization', 'edit'],
};

export const teamMemberUpdate: Capability = {
  name: 'team_member_update',
  description:
    'Use when a workspace user asks to mark one team member active or inactive: "mark ' +
    'that team member inactive", "set the development associate back to active". ' +
    'Stages the change for approval with what it changes from and to. The member id ' +
    "comes from list_team_members. Never use it to change someone's role, permissions " +
    'or job title, or to remove them from the team: those are done by a person. ' +
    NO_DELETE,
  access: 'write',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      member_id: { type: 'string', description: 'The team member id from list_team_members.' },
      status: {
        type: 'string',
        enum: [...TEAM_MEMBER_STATUSES],
        description: 'active (works here now) or inactive (no longer active on the team).',
      },
    },
    required: ['member_id', 'status'],
  },
  output: {
    type: 'object',
    description: 'Confirmation of the status change.',
    fields: { memberId: { type: 'string' }, message: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['team', 'edit'],
};

export const memberTaskUpdate: Capability = {
  name: 'member_task_update',
  description:
    'Use when a workspace user asks to move an existing teammate task between the Team ' +
    'board stages: "mark the board packet task done", "start the volunteer schedule ' +
    'task", "move that task back to open". Stages the move for approval with what it ' +
    'changes from and to. Only Open, In progress and Done, as on the board. To post a ' +
    'NEW task, use member-task-assign. ' +
    NO_DELETE,
  access: 'write',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      task_id: { type: 'string', description: 'The teammate task id.' },
      status: {
        type: 'string',
        enum: [...MEMBER_TASK_STATUSES],
        description: 'open, in_progress, or done.',
      },
    },
    required: ['task_id', 'status'],
  },
  output: {
    type: 'object',
    description: 'Confirmation of the stage move.',
    fields: { taskId: { type: 'string' }, message: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['team', 'tasks', 'edit'],
};
