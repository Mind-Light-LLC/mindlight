/**
 * Shared-contract writes. Each name is a surface write that was missing from
 * the capability catalog and from the general action allowlist.
 *
 * Staging only. The Edge handler refuses. Assistant-action names execute
 * through the existing client handler after a human approves. Edge and skill
 * names keep the executor the surface already declared. Nothing here drops a
 * surface, and nothing here writes a nonprofit row.
 *
 * No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityDomain,
  CapabilityHandler,
  CapabilityInputSchema,
} from './types.ts';

/** How a staged gift was paid. Mirrored by the client handler (`handlers/donorGift.ts`). */
export const DONOR_GIFT_METHODS = [
  'check',
  'cash',
  'card',
  'ach',
  'wire',
  'online',
  'other',
] as const;

const stageOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'Staged for approval only. This Edge handler does not execute the write. ' +
      'A model sentence cannot mark the action complete.',
  });

type Spec = {
  name: string;
  domain: CapabilityDomain;
  purpose: string;
  field?: string;
  input?: CapabilityInputSchema;
};

const SPECS: readonly Spec[] = [
  {
    name: 'program-create',
    domain: 'programs',
    purpose: 'Stage a program on this organization for a named human to approve.',
    field: 'name',
  },
  {
    // A donor arrives with the gift that made them one: the handler writes a
    // donation row, so the gift amount is required and is never saved as 0.
    // Amounts are integer cents here; the handler converts to the dollar column.
    name: 'donor-add',
    domain: 'donors',
    purpose:
      'Stage a new donor and the gift they gave on this organization for a named human ' +
      'to approve. Use it only when the gift amount is known; ask for it when it is not.',
    input: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Donor name, person or organization.' },
        email: { type: 'string', description: 'Optional donor email.' },
        amount_cents: {
          type: 'integer',
          minimum: 1,
          description:
            'Gift amount in US cents as a whole number: $250.00 is 25000. Never pass dollars.',
        },
        gift_date: { type: 'string', description: 'Date the gift was received, as YYYY-MM-DD.' },
        method: {
          type: 'string',
          description: 'How the gift was paid.',
          enum: [...DONOR_GIFT_METHODS],
        },
        notes: { type: 'string', description: 'Optional note about the gift.' },
      },
      required: ['name', 'amount_cents'],
    },
  },
  {
    name: 'volunteer-opportunity-create',
    domain: 'team',
    purpose:
      'Stage a public or draft volunteer opportunity in the Volunteers workspace (including shift hours, street address or virtual format, hands-on duties, Good-to-know requirements, coordinator contact, active /volunteer/:orgRef publishing, and volunteer_people outreach readiness) for a named human to approve.',
    input: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description:
            'Clear public title for the volunteer opportunity (e.g. Wednesday Community Food Drive).',
        },
        description: {
          type: 'string',
          description:
            'Concrete hands-on duties and shift overview for prospective public volunteers.',
        },
        category: {
          type: 'string',
          description:
            'Volunteer category (food_distribution, environmental, tutoring_mentoring, elderly_care, animal_welfare, administrative, pro_bono_professional, community_outreach, event_support, or general).',
        },
        location: {
          type: 'string',
          description: 'Site or venue name (e.g. San Lorenzo Family Help Center Pantry).',
        },
        address: {
          type: 'string',
          description: 'Street address where volunteers check in.',
        },
        city: {
          type: 'string',
          description: 'City for in-person shifts.',
        },
        state: {
          type: 'string',
          description: 'Two-letter US state code (e.g. CA).',
        },
        zip: {
          type: 'string',
          description: 'Postal ZIP code.',
        },
        isVirtual: {
          type: 'boolean',
          description: 'True when the volunteer opportunity is remote or online.',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format.',
        },
        endDate: {
          type: 'string',
          description:
            'End date in YYYY-MM-DD format (defaults to startDate for single-day shifts).',
        },
        startTime: {
          type: 'string',
          description: 'Shift start time in human-readable format (e.g. 8:00 AM).',
        },
        endTime: {
          type: 'string',
          description: 'Shift end time in human-readable format (e.g. 5:00 PM).',
        },
        shifts: {
          type: 'string',
          description:
            'Formatted shift window or split-shift breakdown (e.g. Morning 8:00 AM - 12:30 PM, Afternoon 12:30 PM - 5:00 PM).',
        },
        recurrence: {
          type: 'string',
          description: 'Schedule cadence for the volunteer opportunity.',
          enum: ['one_time', 'weekly', 'biweekly', 'monthly', 'ongoing'],
        },
        capacity: {
          type: 'integer',
          minimum: 1,
          description: 'Maximum number of volunteer spots needed.',
        },
        volunteersNeeded: {
          type: 'integer',
          minimum: 1,
          description: 'Alias for maximum number of volunteer spots needed.',
        },
        roles: {
          type: 'string',
          description: 'Comma-separated volunteer roles or station assignments.',
        },
        skillsNeeded: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional skills or stations displayed as tags on the public card.',
        },
        requirements: {
          type: 'string',
          description:
            'Good-to-know details for volunteers (lifting/standing expectations, closed-toe shoes, minimum age, background check, or check-in instructions).',
        },
        contactName: {
          type: 'string',
          description: 'On-site volunteer coordinator name.',
        },
        contactEmail: {
          type: 'string',
          description: 'On-site volunteer coordinator email address.',
        },
        status: {
          type: 'string',
          description:
            'Publishing status: active publishes immediately on /volunteer/:orgRef upon approval; draft keeps internal only.',
          enum: ['active', 'draft'],
        },
        notifyVolunteerList: {
          type: 'boolean',
          description:
            'True when the user asked to send or announce the opportunity to the active volunteer_people roster.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'expense_categorize',
    domain: 'finance',
    purpose: 'Stage an expense category for a named human to approve.',
    field: 'transactionId',
  },
  {
    name: 'grant-create',
    domain: 'grants',
    purpose: 'Stage a grant pursuit on this organization for a named human to approve.',
    field: 'name',
  },
  {
    name: 'grant-save-to-workspace',
    domain: 'grants',
    purpose: 'Stage saving a cited grant page onto this organization for approval.',
    field: 'sourceUrl',
  },
  {
    name: 'grant_approval',
    domain: 'grants',
    purpose: 'Stage a grant approval decision for a named human to confirm.',
    field: 'grantId',
  },
  {
    name: 'grant_approve',
    domain: 'grants',
    purpose: 'Stage marking a grant approved for a named human to confirm.',
    field: 'grantId',
  },
  {
    name: 'grant_draft',
    domain: 'grants',
    purpose: 'Stage a grant draft for a named human to review.',
    field: 'grantId',
  },
  {
    name: 'grant_outcome',
    domain: 'grants',
    purpose: 'Stage a grant outcome for a named human to confirm.',
    field: 'grantId',
  },
  {
    name: 'grant_submit',
    domain: 'grants',
    purpose: 'Stage a grant submission for a named human to approve before any send.',
    field: 'grantId',
  },
  {
    name: 'mission_edit',
    domain: 'strategy',
    purpose: 'Stage a mission edit for a named human to approve.',
    field: 'mission',
  },
  {
    name: 'mission_seed',
    domain: 'strategy',
    purpose: 'Stage a mission seed for a named human to approve.',
    field: 'mission',
  },
  {
    name: 'payroll_allocate',
    domain: 'finance',
    purpose: 'Stage a payroll allocation for a named human to approve.',
    field: 'amount',
  },
  {
    name: 'program-artifact-approve',
    domain: 'programs',
    purpose: 'Stage approval of a program artifact for a named human to confirm.',
    field: 'artifactId',
  },
  {
    name: 'program-artifact-publish',
    domain: 'programs',
    purpose: 'Stage publication of a program artifact for a named human to confirm.',
    field: 'artifactId',
  },
  {
    name: 'sid-expense-intake',
    domain: 'finance',
    purpose: 'Stage an expense intake for a named human to approve.',
    field: 'vendor',
  },
  {
    name: 'sid-overhead-setup',
    domain: 'finance',
    purpose: 'Stage overhead setup for a named human to approve.',
    field: 'rate',
  },
  {
    name: 'sid-vendor-add',
    domain: 'finance',
    purpose: 'Stage a vendor for a named human to approve.',
    field: 'name',
  },
  {
    name: 'skill_builder',
    domain: 'general',
    purpose: 'Stage an organization recipe for a named human to approve.',
    field: 'name',
  },
  {
    name: 'stage_monitor_commit',
    domain: 'general',
    purpose:
      'Stage a standing monitor or schedule on this organization for a named human to approve.',
    input: {
      type: 'object',
      properties: {
        spec: {
          type: 'object',
          description:
            'Standing monitor specification validated by parseMonitorSpec (title, sourceStream, predicate, optional coalesceWindowSeconds, expiresAt, instructions, level, allowedActions, installId).',
        },
        autoCeilingCents: {
          type: 'integer',
          minimum: 0,
          description: 'Optional per-run ceiling in cents when monitor level is auto.',
        },
        touchesExternalSend: {
          type: 'boolean',
          description:
            'Optional flag when the monitor triggers external email, SMS, or webhook sends.',
        },
        touchesConfidentialCase: {
          type: 'boolean',
          description: 'Optional flag when the monitor touches confidential case records.',
        },
        touchesDisbursement: {
          type: 'boolean',
          description:
            'Optional flag when the monitor touches disbursement or payment release rails.',
        },
      },
      required: ['spec'],
    },
  },
  {
    name: 'retire_monitor_commit',
    domain: 'general',
    purpose:
      'Stage retiring an active standing monitor on this organization for a named human to approve.',
    input: {
      type: 'object',
      properties: {
        monitorId: {
          type: 'string',
          description:
            'Identifier of the active standing monitor to retire. Call list_active_monitors first to resolve the monitor id by title or sourceStream.',
        },
        reason: {
          type: 'string',
          description: 'Optional reason for retiring the standing monitor.',
        },
      },
      required: ['monitorId'],
    },
  },
  {
    name: 'transaction_match',
    domain: 'finance',
    purpose: 'Stage a transaction match for a named human to approve.',
    field: 'transactionId',
  },
];

function toCapability(spec: Spec): Capability {
  const field = spec.field ?? 'id';
  const input: CapabilityInputSchema = spec.input ?? {
    type: 'object',
    properties: {
      [field]: { type: 'string', description: field },
    },
    required: [field],
  };
  return {
    name: spec.name,
    description: `${spec.purpose} Do not execute it from this handler.`,
    access: 'write',
    scope: 'workspace',
    domain: spec.domain,
    input,
    output: {
      type: 'object',
      description: 'Confirmation that the action was staged, not executed.',
      fields: { staged: { type: 'boolean' } },
    },
    preconditions: { requiresAuth: true },
    handler: stageOnly,
    tags: ['shared-contract', spec.domain],
  };
}

export const SHARED_CONTRACT_CAPABILITIES: readonly Capability[] = Object.freeze(
  SPECS.map(toCapability),
);

export const SHARED_CONTRACT_CAPABILITY_NAMES: readonly string[] = Object.freeze(
  SPECS.map((spec) => spec.name),
);
