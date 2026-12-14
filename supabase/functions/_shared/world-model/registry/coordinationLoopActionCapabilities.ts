/**
 * Phil as a bounded principal in the coordination loop: the staged draft.
 *
 * docs/product/COORDINATION_LOOP.md gives the loop six steps and names the door
 * that owns each row. Phil owns none of them. What Phil can do is the writing
 * a member would otherwise do by hand at step 5: draft the confirmation the
 * approver sends to the volunteer. This capability stages that text and
 * NOTHING ELSE. It is offered as a `commits_on_approve` action tool, so the
 * aware loop can only propose it; the proposal lands in `phil_work_items` as
 * `pending_approval`; and its executor is `edge_action`, which the work-item
 * bridge marks non-executable, so approving it records that the wording was
 * accepted and sends nothing. The send happens where it always did: a named
 * approver confirms under Team, Approvals, Volunteer enquiries (the
 * `volunteer-enquiry` door) and sends from the outbound card (the
 * `outbound-approval` door), each of which re-derives authority from the
 * approver's own JWT and stamps the row. A write from here to
 * `volunteer_enquiries` or `outbound_messages` would carry no door header, be
 * recorded as an operator bypass, and mark the loop as not counting, which is
 * exactly why the handler below never touches either table.
 *
 * The handler, when it runs at all (approval), re-reads the enquiry scoped to
 * the caller's organization so a foreign or invented id fails, refuses an
 * enquiry that is already decided, and returns the draft with the next step.
 * The volunteer's email is never selected. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';

/** Bound on the drafted confirmation; a longer draft is a sign of the wrong tool. */
const MESSAGE_MAX = 2000;
/** Enquiry states a confirmation can still be drafted for. */
const DRAFTABLE_STATUSES: readonly string[] = ['pending', 'confirming'];

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const draftVolunteerConfirmationHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const enquiryId = text(args.enquiry_id);
  if (!enquiryId) return { ok: false, error: 'enquiry_id is required' };
  const message = text(args.message);
  if (!message) return { ok: false, error: 'message is required: the confirmation text to send' };
  if (message.length > MESSAGE_MAX) {
    return { ok: false, error: `message is longer than ${MESSAGE_MAX} characters; shorten it` };
  }

  // Tenant guard first: an id from another organization returns nothing and is
  // indistinguishable from a typo, which is the correct outcome for both. The
  // email column is deliberately absent from the select.
  const { data, error } = await ctx.db
    .from('volunteer_enquiries')
    .select('id, status, name')
    .eq('id', enquiryId)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (error) return { ok: false, error: 'Could not read that volunteer enquiry.' };
  const enquiry = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
  if (!enquiry) return { ok: false, error: 'Volunteer enquiry not found in this workspace' };
  const status = text(enquiry.status);
  if (!DRAFTABLE_STATUSES.includes(status)) {
    return {
      ok: false,
      error: `That enquiry is already ${status || 'decided'}; there is nothing left to confirm.`,
    };
  }

  // Nothing is written. The draft goes back to the approver with the door that
  // sends it; the loop tables stay the doors' alone.
  return {
    ok: true,
    data: {
      enquiryId,
      recipientName: text(enquiry.name) || null,
      message,
      sent: false,
      nextStep:
        'Open Team, then Approvals, then Volunteer enquiries. Confirm the enquiry with this ' +
        'wording; an approver sends it from the outbound card. Nothing has been sent.',
    },
    provenance: { source: 'volunteer_enquiries', asOf: new Date().toISOString() },
  };
};

const draftVolunteerConfirmation: Capability = {
  name: 'draft_volunteer_confirmation',
  description:
    'Draft the confirmation message a volunteer will receive after enquiring through the ' +
    'public volunteer page: warm, specific to the posting they asked about, with the next ' +
    "step and who to reach. Pass the enquiry_id from list_coordination_loops (the loop's " +
    'proposalId) and the full message text. This STAGES the wording for a named approver; ' +
    'it never sends anything and never changes the enquiry. Use when a member asks you to ' +
    'reply to, confirm, or welcome a volunteer enquiry.',
  access: 'write',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      enquiry_id: {
        type: 'string',
        description:
          'The volunteer_enquiries id (the loop proposalId from list_coordination_loops).',
      },
      message: {
        type: 'string',
        description:
          'The confirmation text to send, complete and ready to read, under 2000 characters.',
      },
    },
    required: ['enquiry_id', 'message'],
  },
  output: {
    type: 'object',
    description: 'The staged draft, with sent: false and the door that sends it.',
    fields: {
      enquiryId: { type: 'string' },
      message: { type: 'string' },
      sent: { type: 'boolean' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: draftVolunteerConfirmationHandler,
  tags: ['team', 'volunteers', 'coordination-loop', 'operating-loop'],
};

/** The one loop write Phil may propose. The doors own every row it does not touch. */
export const COORDINATION_LOOP_ACTION_CAPABILITIES: readonly Capability[] = Object.freeze([
  draftVolunteerConfirmation,
]);
