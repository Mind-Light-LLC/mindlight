/**
 * Client-bridge write capabilities — register the EXISTING `assistantActions`
 * handlers as world-model `access: 'write'` capabilities so
 * `createBoundedActionTools()` can offer them mid-turn.
 *
 *   event-create         — draft a nonprofit event
 *   team-invite          — invite a teammate by email
 *   member-task-assign   — post a teammate task
 *   campaign-create      — draft a fundraising campaign
 *
 * NO NEW WRITE PATH. Each capability `name` is the SAME kebab-case string the
 * client `ACTION_HANDLERS` registry, the LAM `WRITE_ACTIONS` allowlist, and the
 * platform surface `executor: 'assistant_action'` declaration already use. The
 * aware loop STAGES a `commits_on_approve` TaskActionV1; the work-item bridge
 * emits the canonical `{ actionName, payload }` shape; the existing approval
 * card runs `assistantActions.execute` after the human clicks Approve.
 *
 * STAGING ONLY on the Edge. The capability `handler` is a fail-closed stub: the
 * loop never calls it (`createActionTools` stages only), and if anything does
 * invoke it the stub refuses rather than mutating a nonprofit row from Deno.
 * The real write lives in `src/api/domains/assistantActions/handlers/*`.
 *
 * All are `scope: 'workspace'`, so the bounded action-tool filter keeps them.
 * Input schemas match the payload contracts the client handlers already consume.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';

/**
 * Fail-closed handler shared by every client-bridge capability. Execution is
 * the client `ACTION_HANDLERS` path after approval; this Edge handler exists
 * only so the Capability type is satisfied and can never silently write.
 */
const clientBridgeNotExecutableHandler: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This action is staged for client approval only. The write runs through the ' +
      'existing assistantActions handler after the user approves; it is not ' +
      'executable from the Edge capability path.',
  });

// ─── event-create (workspace, write) ────────────────────────────────────

const eventCreate: Capability = {
  name: 'event-create',
  description:
    'Use when an authenticated workspace user asks to create, schedule, or draft an event ' +
    'for their organization — "set up a gala", "create a volunteer night", "add our workshop". ' +
    'Stages a draft event (not published, not public) for the user to approve. Prefer a clear ' +
    'title; include date, end time, location, capacity, budget, type, and description when the ' +
    'user gave them. Do NOT use it for campaigns (use campaign-create) or for publishing an ' +
    'existing event.',
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Event title. Defaults to "Untitled Event" if omitted.',
      },
      description: {
        type: 'string',
        description: 'What happens, who should come, why it matters.',
      },
      timingNotes: {
        type: 'string',
        description: 'Timing constraints or schedule notes to fold into the description.',
      },
      startsAt: {
        type: 'string',
        description:
          'Start date/time (ISO 8601 preferred). Falls back to event_date, then +7 days.',
      },
      event_date: {
        type: 'string',
        description: 'Alternate start date field (ISO 8601). Used when startsAt is absent.',
      },
      location: {
        type: 'string',
        description: 'City, venue, or address.',
      },
      endsAt: {
        type: 'string',
        description: 'End date/time (ISO 8601 with offset preferred). Must be after the start.',
      },
      maxCapacity: {
        type: 'integer',
        description:
          'Most people who can attend, a whole number of at least 1. For a range, use the top.',
      },
      budget: {
        type: 'number',
        description: 'Planning budget in US dollars (not cents), zero or more. Moves no money.',
      },
      type: {
        type: 'string',
        description: 'Event type: free, paid, or donation_suggested.',
        enum: ['free', 'paid', 'donation_suggested'],
      },
      ticketed: {
        type: 'boolean',
        description: 'When true (or "yes"), forces event_type to paid if type is unset.',
      },
    },
    required: ['name'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a draft event was staged for approval.',
    fields: {
      staged: { type: 'boolean' },
      name: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: clientBridgeNotExecutableHandler,
  tags: ['events', 'create', 'client-bridge'],
};

// ─── team-invite (workspace, write) ─────────────────────────────────────

const teamInvite: Capability = {
  name: 'team-invite',
  description:
    'Use when an authenticated workspace user asks to invite someone to their team — ' +
    '"invite alex@org.org as staff", "add a board member". Stages a team invitation for ' +
    'approval; the invite email sends only after the user (or an approver) confirms. Requires ' +
    'an email address. Do NOT use it to assign a task (use member-task-assign).',
  access: 'write',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      email: {
        type: 'string',
        description: 'Email address to invite.',
      },
      name: {
        type: 'string',
        description: 'Full name of the invitee (optional).',
      },
      role: {
        type: 'string',
        description: 'Workspace role to grant. Defaults to staff.',
      },
    },
    required: ['email'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a team invite was staged for approval.',
    fields: {
      staged: { type: 'boolean' },
      email: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: clientBridgeNotExecutableHandler,
  tags: ['team', 'invite', 'client-bridge'],
};

// ─── member-task-assign (workspace, write) ──────────────────────────────

const memberTaskAssign: Capability = {
  name: 'member-task-assign',
  description:
    'Use when an authenticated workspace user asks to assign a task to a teammate — ' +
    '"ask Jamie to draft the board memo", "assign this follow-up to Alex". Stages a ' +
    "member task for approval. Requires the assignee's profile id (from a prior team " +
    'read) and a short title. Do NOT use it to invite a new teammate (use team-invite).',
  access: 'write',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      assignee_profile_id: {
        type: 'string',
        description: 'Profile id of the teammate who should own the task.',
      },
      title: {
        type: 'string',
        description: 'Short task title.',
      },
      body: {
        type: 'string',
        description: 'Optional longer instructions or context.',
      },
      work_item_id: {
        type: 'string',
        description: 'Optional related phil_work_items id to link.',
      },
    },
    required: ['assignee_profile_id', 'title'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a member task was staged for approval.',
    fields: {
      staged: { type: 'boolean' },
      title: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: clientBridgeNotExecutableHandler,
  tags: ['team', 'tasks', 'client-bridge'],
};

// ─── campaign-create (workspace, write) ─────────────────────────────────

const campaignCreate: Capability = {
  name: 'campaign-create',
  description:
    'Use when an authenticated workspace user asks to create or draft a fundraising ' +
    'campaign — "start a summer drive", "create a $10k annual fund campaign". Stages a ' +
    'draft campaign for approval. Prefer a name and dollar goal when the user gave them. ' +
    'Do NOT use it for one-off events (use event-create) or for map visibility toggles.',
  access: 'write',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Campaign name. Defaults to "Untitled Campaign" if omitted.',
      },
      goal: {
        type: 'number',
        description: 'Fundraising target in USD.',
      },
      campaignType: {
        type: 'string',
        description: 'Campaign type (e.g. annual-fund, awareness). Defaults to annual-fund.',
      },
      type: {
        type: 'string',
        description: 'Alternate type field; used when campaignType is absent.',
      },
      targetAudience: {
        type: 'string',
        description: 'Primary audience for the campaign.',
      },
      target_audience: {
        type: 'string',
        description: 'Snake_case alternate for targetAudience.',
      },
      startDate: {
        type: 'string',
        description: 'Desired start date (YYYY-MM-DD).',
      },
      start_date: {
        type: 'string',
        description: 'Snake_case alternate for startDate.',
      },
      endDate: {
        type: 'string',
        description: 'Desired end date (YYYY-MM-DD).',
      },
      end_date: {
        type: 'string',
        description: 'Snake_case alternate for endDate.',
      },
    },
    required: ['name'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a draft campaign was staged for approval.',
    fields: {
      staged: { type: 'boolean' },
      name: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: clientBridgeNotExecutableHandler,
  tags: ['campaigns', 'create', 'client-bridge'],
};

/** The four client-handler bridge write capabilities. Staging only on Edge. */
export const CLIENT_BRIDGE_CAPABILITIES: readonly Capability[] = Object.freeze([
  eventCreate,
  teamInvite,
  memberTaskAssign,
  campaignCreate,
]);

/** Stable names for allow-lists and drift tests. */
export const CLIENT_BRIDGE_CAPABILITY_NAMES: readonly string[] = Object.freeze(
  CLIENT_BRIDGE_CAPABILITIES.map((c) => c.name),
);
