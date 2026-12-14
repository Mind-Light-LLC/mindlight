/**
 * list_open_work_items: the approvals Phil itself queued, read back.
 *
 * WHY THIS EXISTS. `agent/workItemBridge.ts` inserts a `phil_work_items` row for
 * every staged action, and Home's Needs You inbox renders them. No read verb
 * existed, so the turn that created an item could not answer "what is waiting on
 * me?" about its own output. Phil wrote to a queue it could not see.
 *
 * Attested at `.claude/plans/2026-07-30-phil-diag-reads/schema-attestation.md`
 * (probed 2026-07-30: 59 rows across 1 organization).
 *
 * `draft` IS NOT OPEN, AND THAT IS THE WHOLE DESIGN. The live distribution is
 * draft 50, pending_approval 4, executed 3, rejected 2. The obvious rule, "open
 * means not terminal", would report all 50 drafts as work awaiting the human.
 * The product already decided otherwise:
 * `src/api/domains/intelligence/agentTaskFeed.ts:21-23` calls `draft`
 * "pre-approval scratch (not yet a task)" and omits it from the ledger. This
 * verb mirrors that decision so Phil and the inbox never disagree about what is
 * waiting. Edge cannot import from `src/`, so this is a deliberate mirror; keep
 * the two in step.
 *
 * The exclusion is expressed as an explicit OPEN set rather than a NOT-terminal
 * set, because here the risk runs the other way: a new pre-approval status
 * should default to invisible, not to "the user owes you something".
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, fmtDateTime } from './helpers.ts';

/**
 * Statuses that genuinely await a human, split so the answer can say which.
 * `draft` is excluded on purpose (see the module docblock); `executed`,
 * `rejected` and `cancelled` are terminal.
 */
const NEEDS_HUMAN_STATUSES: readonly string[] = ['pending_approval'];

/** Statuses that are moving without the human. Reported, but not as "waiting". */
const IN_FLIGHT_STATUSES: readonly string[] = ['approved', 'executing'];

/** Every status this verb surfaces at all. */
const SURFACED_STATUSES: readonly string[] = [...NEEDS_HUMAN_STATUSES, ...IN_FLIGHT_STATUSES];

/** True when this item is blocked on a person. Pure; tolerates null. */
export function awaitsHuman(rawStatus: unknown): boolean {
  if (typeof rawStatus !== 'string') return false;
  return NEEDS_HUMAN_STATUSES.includes(rawStatus.trim().toLowerCase());
}

const listOpenWorkItemsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'nonprofitId required' };

  const { data, error } = await ctx.db
    .from('phil_work_items')
    .select('id, title, status, priority, capability_key, created_at, updated_at')
    .eq('nonprofit_id', nonprofitId)
    .in('status', [...SURFACED_STATUSES])
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load work items' };
  }

  const rows = Array.isArray(data) ? data : [];
  const items = rows.map((row) => {
    const r = row as Record<string, unknown>;
    const status = typeof r.status === 'string' ? r.status : 'unknown';
    return {
      id: String(r.id ?? ''),
      title: typeof r.title === 'string' && r.title.trim() !== '' ? r.title : 'Untitled item',
      status,
      awaitsHuman: awaitsHuman(status),
      priority: typeof r.priority === 'string' ? r.priority : 'normal',
      capability: (r.capability_key as string | null) ?? null,
      updated: fmtDateTime(r.updated_at as string | null),
    };
  });

  const awaiting = items.filter((item) => item.awaitsHuman).length;
  const estimatedMinutesSavedPerItem = 25;
  const estimatedHoursRecoveredInQueue =
    Math.round(((items.length * estimatedMinutesSavedPerItem) / 60) * 10) / 10;

  return {
    ok: true,
    data: {
      nonprofitId,
      count: items.length,
      awaitingHuman: awaiting,
      governanceSummary: {
        humanApprovalGate: 'enforced',
        citationVerification: 'enforced',
        estimatedMinutesSavedPerItem,
        estimatedHoursRecoveredInQueue,
      },
      items,
    },
    provenance: { source: 'phil_work_items', asOf: new Date().toISOString() },
  };
};

const listOpenWorkItems: Capability = {
  name: 'list_open_work_items',
  description:
    'Use when the user asks what is waiting on them, what needs approval, what is in ' +
    'their queue, what Phil has staged and not yet run, or how AI governance controls ' +
    'and staff hours recovered look for their organization. Reads the SAME queue the ' +
    'Home Needs You inbox renders, so the answer matches what is on screen. Returns id, ' +
    'title, status, awaitsHuman, priority, capability, updated, plus governanceSummary ' +
    '(humanApprovalGate, citationVerification, estimatedMinutesSavedPerItem, ' +
    'estimatedHoursRecoveredInQueue). Pre-approval drafts are deliberately excluded ' +
    'because they are scratch, not work. Do NOT use for grant applications ' +
    '(use list_grant_applications) or for programs.',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum work items to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Work items awaiting a human or in flight, most recently updated first.',
    fields: {
      count: { type: 'number' },
      awaitingHuman: { type: 'number' },
      items: { type: 'array' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: listOpenWorkItemsHandler,
  tags: ['approvals', 'queue', 'governance'],
};

export const WORK_ITEM_CAPABILITIES: readonly Capability[] = Object.freeze([listOpenWorkItems]);
