/**
 * The one write branch of the LAM runner (thread 3, dark behind
 * `phil.action_receipts`). A person clicked Approve on a staged write; this
 * sends it to `approve-staged-write` and turns the answer into a step receipt.
 *
 * The runner reaches this only when all of these hold: the host supplied
 * `approveWrite` (the flag is on), the run is `apply_plan` with an explicit
 * user confirmation, the step is `commits_on_approve`, and the server can
 * approve the action (today only `event-create`). Everything else keeps the
 * old `write_action_not_executed_v1` block. The server re-checks all of it.
 *
 * No `any`. No em dashes.
 */

import {
  isPhilApprovableWriteAction,
  isPhilWriteRefusal,
  type PhilApproveWriteOutcome,
} from '@api/domains/intelligence/philApprovedWriteActions';
import type { TaskActionV1 } from '../schema/taskActionTypes';
import type { LamStepReceiptV2, TaskActionRunnerDeps } from './taskActionRunnerDeps';

const STAGED_ID_MAX = 200;

/** Stable JSON (sorted keys) so the same payload always hashes the same. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/** FNV-1a, 32 bit, hex. Not security: only a stable short key for a payload. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * The staged action's id. The server allows one approval per id, so a second
 * click on the same proposal never creates a second record. Within a run the
 * step is the proposal (an edit before approving is still the same proposal);
 * without a run id the payload joins the key so two proposals in one thread
 * never collide.
 */
export function stagedActionIdFor(
  action: TaskActionV1,
  context: { runId?: string | null; conversationId?: string | null },
): string {
  const step = `${action.stepIndex}:${action.target.trim()}`;
  const id = context.runId
    ? `run:${context.runId}:${step}`
    : `conv:${context.conversationId ?? 'none'}:${step}:${fnv1a(stableJson(action.args))}`;
  return id.slice(0, STAGED_ID_MAX);
}

function titleOf(args: Record<string, unknown>, writeAction: string): string {
  const name = typeof args.name === 'string' ? args.name.trim() : '';
  if (name) return name;
  const title = typeof args.title === 'string' ? args.title.trim() : '';
  if (title) return title;
  if (writeAction === 'program-create') return 'Untitled Program';
  if (writeAction === 'member-task-assign') return 'Untitled Task';
  if (writeAction === 'campaign-create') return 'Untitled Campaign';
  if (writeAction === 'volunteer-opportunity-create') return 'Volunteer signup';
  return 'Untitled Event';
}

type StepBase = Pick<LamStepReceiptV2, 'stepIndex' | 'actionKind' | 'target'>;

/** Turn the server's answer into a step receipt. A refusal keeps the server's message. */
export function approvedWriteStepFromOutcome(
  base: StepBase,
  action: TaskActionV1,
  outcome: PhilApproveWriteOutcome,
): Omit<LamStepReceiptV2, 'durationMs'> {
  const writeAction = action.target.trim();
  if (!isPhilWriteRefusal(outcome)) {
    const r = outcome.receipt;
    return {
      ...base,
      status: 'ok',
      detail: 'approved_write_committed',
      approvedWrite: {
        outcome: 'committed',
        writeAction,
        title: titleOf(action.args, writeAction),
        recordId: r.recordId,
        recordLink: r.recordLink,
        auditId: r.auditId,
        auditRecordId: r.auditRecordId,
        undoUntil: r.undoUntil,
      },
    };
  }
  return {
    ...base,
    status: outcome.reason === 'transport_error' ? 'error' : 'blocked',
    detail: `approved_write_refused_${outcome.reason}`.slice(0, 500),
    approvedWrite: {
      outcome: 'refused',
      writeAction,
      reason: outcome.reason,
      message: outcome.message,
    },
  };
}

/**
 * The `approveWrite` dependency when this step may commit, otherwise null (the
 * step stays blocked): the flag supplied it, the person explicitly confirmed an
 * `apply_plan`, the step is `commits_on_approve`, and the server can approve it.
 */
export function approvedWriteFor(
  action: TaskActionV1,
  deps: TaskActionRunnerDeps,
  approvedByUser: boolean,
): NonNullable<TaskActionRunnerDeps['approveWrite']> | null {
  const ok =
    approvedByUser &&
    action.risk === 'commits_on_approve' &&
    isPhilApprovableWriteAction(action.target);
  return ok && deps.approveWrite ? deps.approveWrite : null;
}

/** Send one approved staged write to the server. */
export async function runApprovedWriteStep(
  action: TaskActionV1,
  deps: TaskActionRunnerDeps & {
    approveWrite: NonNullable<TaskActionRunnerDeps['approveWrite']>;
  },
): Promise<Omit<LamStepReceiptV2, 'durationMs'>> {
  const base: StepBase = {
    stepIndex: action.stepIndex,
    actionKind: action.actionKind,
    target: action.target,
  };
  const runId = deps.auditContext.assistantRunId ?? null;
  const conversationId = deps.auditContext.conversationId ?? null;
  const outcome = await deps.approveWrite({
    writeAction: action.target.trim(),
    stagedActionId: stagedActionIdFor(action, { runId, conversationId }),
    payload: action.args,
    conversationId,
    runId,
  });
  return approvedWriteStepFromOutcome(base, action, outcome);
}
