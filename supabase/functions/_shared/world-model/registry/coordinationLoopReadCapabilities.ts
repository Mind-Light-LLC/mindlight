/**
 * The coordination loop ledger, READ ONLY, for Phil.
 *
 * `public.coordination_loops` and `coordination_loop_steps` are the proof
 * objects behind docs/product/COORDINATION_LOOP.md: one row per loop, an
 * append-only step per proven stage, each step carrying the principal that made
 * it. The doors that WRITE them (volunteer-enquiry, outbound-approval, the
 * recorder triggers) belong to T378 to T391 and are not touched here. This verb
 * lets Phil answer "where is the volunteer enquiry from Tuesday", "how many
 * loops completed without an operator", or "what step is this loop waiting on"
 * from the ledger, which is the only place those facts exist.
 *
 * Tenant-scoped on `nonprofit_id` (the verified caller's organization) on both
 * tables. The proposer's email is on the enquiry row, never on the loop, and
 * the loop rows carry no free text, so nothing personal reaches the model
 * through this read. Coarse for citation purposes: no loop kind exists in the
 * closed citation set, and inventing one is a contract change for another cell.
 * No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit } from './helpers.ts';

const MAX_LOOPS = 25;
const MAX_STEPS = 6 * MAX_LOOPS;

const LOOP_STATUSES: readonly string[] = ['open', 'completed', 'declined'];

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

const listCoordinationLoopsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const limit = clampLimit(args.limit, 1, MAX_LOOPS, 10);
  const status = text(args.status);

  let query = ctx.db
    .from('coordination_loops')
    .select(
      'id, kind, proposal_table, proposal_id, status, outcome, bypassed, platform_staff_acted, opened_at, completed_at, deleted_at',
    )
    .eq('nonprofit_id', nonprofitId);
  if (status && LOOP_STATUSES.includes(status)) query = query.eq('status', status);
  const { data, error } = await query
    .order('opened_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false, error: 'Could not read the coordination loops.' };

  // Soft-deleted loops are dropped here rather than with an IS filter: the
  // registry's builder contract carries no `is`, and the column is selected so
  // the drop is visible in the row rather than implied.
  const loopRows = (Array.isArray(data) ? (data as Record<string, unknown>[]) : []).filter(
    (row) => row.deleted_at === null || row.deleted_at === undefined,
  );
  const loopIds = loopRows.map((row) => String(row.id ?? ''));

  let stepRows: Record<string, unknown>[] = [];
  if (loopIds.length > 0) {
    const steps = await ctx.db
      .from('coordination_loop_steps')
      .select('id, loop_id, seq, step, principal_kind, door, recorded_at')
      .eq('nonprofit_id', nonprofitId)
      .in('loop_id', loopIds)
      .order('seq', { ascending: true })
      .limit(MAX_STEPS);
    if (steps.error) return { ok: false, error: 'Could not read the coordination loop steps.' };
    stepRows = Array.isArray(steps.data) ? (steps.data as Record<string, unknown>[]) : [];
  }

  // The proposal behind each volunteer-enquiry loop: name, note and the
  // posting asked about, so a member can ask Phil to draft the reply. The
  // email column is never selected; the org holds it on the enquiry row.
  const enquiryIds = loopRows
    .filter((row) => text(row.proposal_table) === 'volunteer_enquiries')
    .map((row) => text(row.proposal_id))
    .filter((id): id is string => id !== null);
  const proposals = new Map<string, Record<string, unknown>>();
  if (enquiryIds.length > 0) {
    const enquiries = await ctx.db
      .from('volunteer_enquiries')
      .select('id, name, note, status, opportunity_snapshot')
      .eq('nonprofit_id', nonprofitId)
      .in('id', enquiryIds)
      .limit(MAX_LOOPS);
    if (!enquiries.error && Array.isArray(enquiries.data)) {
      for (const row of enquiries.data as Record<string, unknown>[]) {
        proposals.set(String(row.id ?? ''), row);
      }
    }
  }

  const loops = loopRows.map((row) => {
    const id = String(row.id ?? '');
    const enquiry = proposals.get(text(row.proposal_id) ?? '') ?? null;
    const snapshot =
      enquiry && enquiry.opportunity_snapshot && typeof enquiry.opportunity_snapshot === 'object'
        ? (enquiry.opportunity_snapshot as Record<string, unknown>)
        : null;
    const proposal = enquiry
      ? {
          name: text(enquiry.name),
          note: text(enquiry.note),
          status: text(enquiry.status),
          opportunityTitle: snapshot ? text(snapshot.title) : null,
        }
      : null;
    const steps = stepRows
      .filter((step) => String(step.loop_id ?? '') === id)
      .sort((a, b) => Number(a.seq ?? 0) - Number(b.seq ?? 0))
      .map((step) => ({
        seq: typeof step.seq === 'number' ? step.seq : null,
        step: text(step.step),
        principalKind: text(step.principal_kind),
        door: text(step.door),
        recordedAt: text(step.recorded_at),
      }));
    return {
      id,
      kind: text(row.kind),
      proposalTable: text(row.proposal_table),
      proposalId: text(row.proposal_id),
      status: text(row.status),
      outcome: text(row.outcome),
      bypassed: row.bypassed === true,
      platformStaffActed: row.platform_staff_acted === true,
      openedAt: text(row.opened_at),
      completedAt: text(row.completed_at),
      proposal,
      stepsRecorded: steps.length,
      steps,
    };
  });

  return {
    ok: true,
    data: { nonprofitId, count: loops.length, loops },
    provenance: { source: 'coordination_loops', asOf: new Date().toISOString() },
  };
};

const listCoordinationLoops: Capability = {
  name: 'list_coordination_loops',
  description:
    'List the coordination loops recorded for this organization: each loop (for example a ' +
    'volunteer enquiry from the public page) with its status (open, completed, declined), ' +
    'outcome, whether an operator bypassed it, and the steps recorded so far with the ' +
    'principal that made each one. Use when the user asks about a pending volunteer ' +
    'enquiry, which loops completed, or what a loop is waiting on. Read only: confirming, ' +
    'declining and sending happen through the approval surface, never from here.',
  access: 'read',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        description: 'Optional filter: open, completed or declined.',
        enum: [...LOOP_STATUSES],
      },
      limit: {
        type: 'integer',
        description: 'Maximum loops to return (1-25). Default 10.',
        minimum: 1,
        maximum: MAX_LOOPS,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Coordination loops, newest first, each with its recorded steps.',
    fields: { count: { type: 'number' }, loops: { type: 'array' } },
  },
  preconditions: { requiresAuth: true },
  handler: listCoordinationLoopsHandler,
  tags: ['team', 'volunteers', 'coordination-loop', 'operating-loop'],
};

/** The loop ledger read, alone: the doors are other cells' and never Phil's. */
export const COORDINATION_LOOP_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  listCoordinationLoops,
]);
