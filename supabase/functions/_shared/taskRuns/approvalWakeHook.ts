/**
 * Approval as a wake trigger (Phil v1 B2, D3; tracker AO4).
 *
 * After a person approves, executes or rejects a work item, phil-ops calls
 * `wakeTaskRunForDecision` with the decided row. When that row was staged by a
 * widget task run, this enqueues ONE resume job for the run (idempotent per
 * run, item, phase and decided payload), and when `PHIL_ACTORS_RUNTIME_ENABLED`
 * is active (or `deps.signalActorWake` is injected), also signals the durable
 * `StandingTaskActor` (`approval_decided` bound to `workItemId`, `outcome`,
 * and `payloadSha256`) fail-soft alongside the Postgres resume enqueue.
 *
 * FAIL-SOFT. The decision already stands when this runs; a failure here is
 * logged and returned, never thrown, so it can never undo or fail an approval.
 * No `any`, no em dashes.
 */

import {
  type ActorBridgeClient,
  buildStandingTaskApprovalSignal,
  createActorBridgeClient,
  isActorRuntimeEnabled,
} from '../actorBridge/mod.ts';
import { type ApprovalDecisionPhase, enqueueApprovalWake } from './approvalWake.ts';
import { actingUserOf } from './schedule.ts';
import { sha256Hex, stableJson } from './steps.ts';
import type { EnqueueResult, TaskRunStore } from './types.ts';

export type WakeOutcome = 'approved' | 'declined';

/** The decided row, as phil-ops returns it (WORK_ITEM_SELECT_COLUMNS). */
export interface DecidedWorkItem {
  id: string;
  nonprofit_id: string;
  status: string;
  draft_action: unknown;
  trace: unknown;
  approved_by?: string | null;
}

export interface WakeTarget {
  runKey: string;
  installId: string;
}

export interface ActorWakeSignalRequest {
  nonprofitId: string;
  runKey: string;
  installId: string;
  actingUserId: string;
  workItemId: string;
  outcome: WakeOutcome;
  decisionPhase: ApprovalDecisionPhase;
  payloadSha256: string;
}

export type ActorWakeSignalOutcome =
  | { status: 'delivered'; actorId: string }
  | { status: 'disabled' }
  | { status: 'failed'; reason: string };

export interface ApprovalWakeDeps {
  store: Pick<TaskRunStore, 'loadInstall' | 'enqueue'>;
  /** The run's first job (phil_jobs, id = runKey) in that org, or null. */
  loadRunJob(
    runKey: string,
    nonprofitId: string,
  ): Promise<{ payload: Record<string, unknown> } | null>;
  now(): Date;
  log?: (message: string, detail: Record<string, unknown>) => void;
  /** Optional fail-soft seam signaling `StandingTaskActor` on `phil-actors`. */
  signalActorWake?: (input: ActorWakeSignalRequest) => Promise<ActorWakeSignalOutcome>;
}

export type WakeResult =
  | { status: 'not_a_task_run' }
  | { status: 'not_decided'; itemStatus: string }
  | { status: 'refused'; reason: string }
  | { status: 'enqueued'; result: EnqueueResult; actorWake?: ActorWakeSignalOutcome }
  | { status: 'failed'; reason: string };

const DECIDED: Record<WakeOutcome, readonly ApprovalDecisionPhase[]> = {
  approved: ['approved', 'executing', 'executed'],
  declined: ['rejected', 'cancelled'],
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function suffix(value: unknown, prefix: string): string | null {
  if (typeof value !== 'string' || !value.startsWith(prefix)) return null;
  const rest = value.slice(prefix.length).trim();
  return rest.length > 0 && rest.length <= 200 ? rest : null;
}

/** The task run that staged this row, or null when another surface staged it. */
export function wakeTargetFor(row: Pick<DecidedWorkItem, 'trace'>): WakeTarget | null {
  const trace = record(row.trace);
  const runKey = suffix(trace.groupKey, 'headless:');
  const installId = suffix(trace.origin, 'task:');
  return runKey && installId ? { runKey, installId } : null;
}

/** The approved payload's fingerprint: what the resume binds the decision to. */
export async function payloadHashOf(draftAction: unknown): Promise<string> {
  return await sha256Hex(stableJson(draftAction ?? null));
}

/** Default fail-soft bridge signaling `StandingTaskActor` over `actorBridge`. */
export async function signalActorWakeWithBridge(
  input: ActorWakeSignalRequest,
  client: ActorBridgeClient = createActorBridgeClient(),
): Promise<ActorWakeSignalOutcome> {
  const { address, signal } = buildStandingTaskApprovalSignal(input);
  const outcome = await client.signal(address, signal);
  if (outcome.ok) return { status: 'delivered', actorId: outcome.actorId };
  if (outcome.status === 'disabled') return { status: 'disabled' };
  return { status: 'failed', reason: outcome.message };
}

const defaultLog = (message: string, detail: Record<string, unknown>) =>
  console.warn(message, detail);

export async function wakeTaskRunForDecision(
  deps: ApprovalWakeDeps,
  row: DecidedWorkItem,
  outcome: WakeOutcome,
): Promise<WakeResult> {
  const log = deps.log ?? defaultLog;
  const target = wakeTargetFor(row);
  if (!target) return { status: 'not_a_task_run' };
  const decisionPhase = DECIDED[outcome].find((phase) => phase === row.status);
  if (!decisionPhase) {
    return { status: 'not_decided', itemStatus: row.status };
  }
  const detail = { workItemId: row.id, runKey: target.runKey, outcome };
  try {
    const install = await deps.store.loadInstall(target.installId);
    if (!install || install.nonprofit_id !== row.nonprofit_id) {
      log('[approval-wake] install not found in the item org; no resume', detail);
      return { status: 'refused', reason: 'install_not_found' };
    }
    const userId = actingUserOf(install);
    if (!userId) return { status: 'refused', reason: 'no_installer' };
    const job = await deps.loadRunJob(target.runKey, row.nonprofit_id);
    const payload = job?.payload ?? {};
    const scheduled = typeof payload.scheduledFor === 'string' ? payload.scheduledFor : '';
    const promiseId = typeof payload.promiseId === 'string' ? payload.promiseId : undefined;
    const now = deps.now();
    const payloadSha256 = await payloadHashOf(row.draft_action);
    const result = await enqueueApprovalWake(deps.store, {
      nonprofitId: row.nonprofit_id,
      userId,
      installId: install.id,
      scheduledFor: Number.isNaN(Date.parse(scheduled)) ? now.toISOString() : scheduled,
      fromRunId: target.runKey,
      runKey: target.runKey,
      workItemId: row.id,
      outcome,
      decisionPhase,
      completedSteps: [],
      payloadHash: payloadSha256,
      ...(promiseId ? { promiseId } : {}),
      now,
    });
    if (result.status === 'failed') {
      log('[approval-wake] enqueue failed', { ...detail, reason: result.reason });
    }

    const shouldSignalActor = deps.signalActorWake !== undefined || isActorRuntimeEnabled();
    if (!shouldSignalActor) {
      return { status: 'enqueued', result };
    }

    const actingUserId =
      typeof row.approved_by === 'string' && row.approved_by.trim()
        ? row.approved_by.trim()
        : userId;
    let actorWake: ActorWakeSignalOutcome;
    try {
      const invokeSignal = deps.signalActorWake ?? signalActorWakeWithBridge;
      actorWake = await invokeSignal({
        nonprofitId: row.nonprofit_id,
        runKey: target.runKey,
        installId: install.id,
        actingUserId,
        workItemId: row.id,
        outcome,
        decisionPhase,
        payloadSha256,
      });
      if (actorWake.status === 'failed') {
        log('[approval-wake] actor signal failed; Postgres resume stands', {
          ...detail,
          reason: actorWake.reason,
        });
      }
    } catch (actorErr) {
      const reason = actorErr instanceof Error ? actorErr.message.slice(0, 200) : 'unknown';
      log('[approval-wake] actor signal threw; Postgres resume stands', { ...detail, reason });
      actorWake = { status: 'failed', reason };
    }

    return { status: 'enqueued', result, actorWake };
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 200) : 'unknown';
    log('[approval-wake] wake failed; the decision stands', { ...detail, reason });
    return { status: 'failed', reason };
  }
}
