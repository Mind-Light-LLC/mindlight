/**
 * Phil tool declarations: Grants. One `PhilToolDecl` per tool; see `types.ts`.
 *
 * The edit tools at the end (area cell PHIL-EDIT-GRANTS) stage one kind of
 * change to a grant application or milestone for approval, one tool per action.
 * Each edit carries a `change` spec (the from -> to card and its tenant-scoped
 * current-value read), a governed surface write that the client handler
 * executes after approval, and its capability (`grantsEditCapabilities.ts`).
 * The last edit, `grant_budget_rebalance` (cell T9), moves cents between two
 * lines of one grant budget (`grantsBudgetCapabilities.ts`).
 *
 * ORDER MATTERS. The router offers a bounded number of write tools per turn and
 * takes them in catalog order, so the most used edit comes first.
 * No `any`, no em dashes.
 */

import {
  card,
  type PhilToolChangeField,
  type PhilToolDecl,
  type PhilToolStageTier,
  type PhilToolSurfaceWrite,
} from './types.ts';
import type { Capability } from '../../world-model/registry/types.ts';
import {
  grantApplicationSetDeadline,
  grantApplicationSetOwner,
  grantApplicationSetStatus,
  grantApplicationUpdate,
  grantMilestoneAdd,
  grantMilestoneUpdate,
} from './grantsEditCapabilities.ts';
import { grantBudgetRebalance } from './grantsBudgetCapabilities.ts';
import {
  applicationStatus,
  calendarDate,
  dollars,
  milestoneStatus,
  plainText,
  teammate,
} from './grantsEditFormat.ts';

const APPLICATIONS = 'grants:applications';
const APP_TABLE = 'nonprofit_grant_applications';
const APP_UNCHANGED = 'Everything else on the application stays the same.';

/** Governed write on the Trail; `confirm` where the change is a statement about funds. */
const onTrail = (level: 'approve' | 'confirm'): PhilToolSurfaceWrite => ({
  surfaceId: APPLICATIONS,
  level,
  executor: 'assistant_action',
});

type GrantsLevel = 'approve' | 'confirm';

/**
 * The F3 list fields every grants edit shares: a commit on approval, offered in
 * the grants pack, and a write-gate grant at the same level as its surface write
 * (`platform-surface-registry.test.ts` holds them equal). The staging floor and
 * the router keywords differ per tool.
 */
function grantsLists(level: GrantsLevel, stageTier: PhilToolStageTier, keywords: string[]) {
  return {
    risk: 'commits_on_approve' as const,
    pack: 'grants' as const,
    gate: { feature: 'grants', level },
    stageTier,
    keywords,
  };
}

/** An edit to one application: the given fields, read from the same-named columns. */
function applicationEdit(
  capability: Capability,
  title: string,
  level: GrantsLevel,
  fields: PhilToolChangeField[],
  stageTier: PhilToolStageTier,
  keywords: string[],
): PhilToolDecl {
  return {
    name: capability.name,
    card: card(title, 'grants', 'grants', 'form'),
    pillars: ['grants'],
    offered: true,
    capability,
    surface: onTrail(level),
    ...grantsLists(level, stageTier, keywords),
    change: {
      fields,
      unchanged: APP_UNCHANGED,
      current: {
        table: APP_TABLE,
        idArg: 'application_id',
        columns: Object.fromEntries(fields.map((f) => [f.key, f.key])),
      },
    },
  };
}

const MILESTONE_FIELDS: PhilToolChangeField[] = [
  { key: 'status', label: 'Status', format: milestoneStatus },
  { key: 'due_date', label: 'Due date', format: calendarDate },
  { key: 'title', label: 'Milestone', format: plainText },
  { key: 'owner_profile_id', label: 'Owner', format: teammate },
  { key: 'description', label: 'Notes', format: plainText },
];

/**
 * The edits, most used first: the router offers a bounded number of write tools
 * per turn and takes them in catalog order.
 */
const EDIT_TOOLS: readonly PhilToolDecl[] = [
  // confirm: an awarded or declined stage is a statement about funds.
  applicationEdit(
    grantApplicationSetStatus,
    'Change Grant Stage',
    'confirm',
    [{ key: 'status', label: 'Stage', format: applicationStatus }],
    3,
    ['stage', 'status', 'submitted', 'declined', 'drafting', 'pass on', 'mark'],
  ),
  applicationEdit(
    grantApplicationSetDeadline,
    'Change Grant Deadline',
    'approve',
    [{ key: 'reminder_date', label: 'Deadline', format: calendarDate }],
    3,
    ['deadline', 'due', 'push', 'move', 'date'],
  ),
  applicationEdit(
    grantApplicationSetOwner,
    'Change Grant Owner',
    'approve',
    [{ key: 'assignee_id', label: 'Owner', format: teammate }],
    3,
    ['assign', 'owner', 'unassign', 'reassign', 'who owns'],
  ),
  // confirm: the awarded amount is a statement about funds.
  applicationEdit(
    grantApplicationUpdate,
    'Update Grant Application',
    'confirm',
    [
      { key: 'amount_awarded', label: 'Amount awarded', format: dollars },
      { key: 'notes', label: 'Notes', format: plainText },
    ],
    2,
    ['amount awarded', 'award amount', 'awarded', 'note', 'notes'],
  ),
  {
    name: grantMilestoneUpdate.name,
    card: card('Update Grant Milestone', 'grants', 'grants', 'form'),
    pillars: ['grants'],
    offered: true,
    capability: grantMilestoneUpdate,
    surface: onTrail('approve'),
    ...grantsLists('approve', 4, ['milestone', 'milestones', 'done', 'skip', 'step']),
    change: {
      fields: MILESTONE_FIELDS,
      unchanged: 'The rest of the milestone and the application stay the same.',
      current: {
        table: 'grant_application_milestones',
        idArg: 'milestone_id',
        columns: Object.fromEntries(MILESTONE_FIELDS.map((f) => [f.key, f.key])),
      },
    },
  },
  {
    name: grantMilestoneAdd.name,
    card: card('Add Grant Milestone', 'grants', 'grants', 'form'),
    pillars: ['grants'],
    offered: true,
    capability: grantMilestoneAdd,
    surface: onTrail('approve'),
    ...grantsLists('approve', 4, ['milestone', 'step', 'new milestone']),
  },
  // confirm: budget lines are what the funder reads. No change spec: the
  // before and after of both lines ride on the args (`from_cents_now`,
  // `to_cents_now`) and the client handler refuses when they went stale.
  {
    name: grantBudgetRebalance.name,
    card: card('Fix Grant Budget Lines', 'grants', 'grants', 'form'),
    pillars: ['grants'],
    offered: true,
    capability: grantBudgetRebalance,
    surface: onTrail('confirm'),
    ...grantsLists('confirm', 3, ['budget', 'budget line', 'rebalance', 'indirect', 'line item']),
  },
];

// prettier-ignore
export const GRANTS_TOOLS: readonly PhilToolDecl[] = [
  { name: 'grant-create', card: card('Create Grant Opportunity', 'grants', 'grants', 'form'), pillars: ['grants'] },
  { name: 'grant-save-to-workspace', card: card('Save Grant to Workspace', 'grants', 'grants', 'form') },
  { name: 'record_awarded_grant', card: card('Record Awarded Grant', 'grants', 'grants', 'form'), pillars: ['grants'] },
  { name: 'propose_grant_allocation', card: card('Propose Grant Allocation', 'grants', 'grants', 'form'), pillars: ['grants'] },
  { name: 'grant_outcome', card: card('Record Grant Outcome', 'grants', 'grants', 'form') },
  { name: 'grant_draft', card: card('Draft Grant Narrative', 'grants', 'grants', 'draft') },
  { name: 'grant-draft-proposal', card: card('Draft Grant Proposal', 'grants', 'grants', 'draft') },
  { name: 'draft_loi', card: card('Draft Letter of Inquiry', 'grants', 'grants', 'draft'), pillars: ['grants'] },
  { name: 'draft_grant_application', card: card('Draft Grant Application', 'grants', 'grants', 'draft') },
  { name: 'create-application-folder', card: card('Create Application Folder', 'grants', 'grants', 'form') },
  { name: 'generate-loi-docx', card: card('Export LOI Document', 'grants', 'grants', 'form') },
  ...EDIT_TOOLS,
];
