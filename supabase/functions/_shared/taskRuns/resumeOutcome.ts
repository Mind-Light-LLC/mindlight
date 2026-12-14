import { payloadHashOf } from './approvalWakeHook.ts';

export type ResumeOutcome =
  | { kind: 'refused'; reason: string }
  | { kind: 'cancelled' | 'delivered' }
  | { kind: 'waiting'; status: 'awaiting_approval' | 'awaiting_execution'; pending: number };

type CurrentItem = Record<string, unknown> & {
  id: string;
  nonprofit_id: string;
  status: string;
};

const STATUSES = new Set([
  'draft',
  'pending_approval',
  'approved',
  'executing',
  'executed',
  'rejected',
  'cancelled',
]);
const CANCELLED = new Set(['rejected', 'cancelled']);

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function currentItem(value: unknown): value is CurrentItem {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    typeof value.nonprofit_id === 'string' &&
    typeof value.status === 'string' &&
    STATUSES.has(value.status) &&
    record(value.draft_action)
  );
}

function executionRecorded(item: CurrentItem): boolean {
  return (
    typeof item.executed_at === 'string' &&
    Number.isFinite(Date.parse(item.executed_at)) &&
    record(item.trace) &&
    record(item.trace.executedResult) &&
    (item.trace.runFailure === null || item.trace.runFailure === undefined)
  );
}

/** Checks recorded state, not the authenticity of an external provider receipt. */
export async function inspectResumeOutcome(input: {
  rows: readonly unknown[];
  nonprofitId: string;
  stagedIds: readonly string[];
  workItemId: string;
  outcome: 'approved' | 'declined';
  payloadHash?: string;
}): Promise<ResumeOutcome> {
  const refused = (reason: string): ResumeOutcome => ({ kind: 'refused', reason });
  if (!input.payloadHash || !/^[0-9a-f]{64}$/.test(input.payloadHash)) {
    return refused('resume has no valid decision payload hash');
  }
  const expected = new Set(input.stagedIds);
  const items = new Map<string, CurrentItem>();
  for (const row of input.rows) {
    if (
      !currentItem(row) ||
      row.nonprofit_id !== input.nonprofitId ||
      !expected.has(row.id) ||
      items.has(row.id)
    ) {
      return refused('current work-item evidence is invalid');
    }
    items.set(row.id, row);
  }
  if (items.size !== expected.size) return refused('a staged work item is missing');
  const decided = items.get(input.workItemId);
  if (!decided || (await payloadHashOf(decided.draft_action)) !== input.payloadHash) {
    return refused('the decided proposal has changed');
  }
  if (input.outcome === 'declined' && !CANCELLED.has(decided.status)) {
    return refused('the declined decision no longer matches the work item');
  }
  if ([...items.values()].some((item) => CANCELLED.has(item.status))) {
    return { kind: 'cancelled' };
  }
  const waiting = [...items.values()].filter((item) => item.status !== 'executed');
  if (waiting.length > 0) {
    return {
      kind: 'waiting',
      status: waiting.some((item) => item.status === 'draft' || item.status === 'pending_approval')
        ? 'awaiting_approval'
        : 'awaiting_execution',
      pending: waiting.length,
    };
  }
  if (![...items.values()].every(executionRecorded)) {
    return refused('a staged work item has no successful recorded execution outcome');
  }
  return { kind: 'delivered' };
}
