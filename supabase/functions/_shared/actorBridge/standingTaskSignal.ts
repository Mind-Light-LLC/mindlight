/**
 * Canonical `StandingTaskActor` `approval_decided` signal builder for `actorBridge`.
 * No `any`, no em dashes.
 */

import type { ActorAddress, StandingTaskApprovalSignal } from './types.ts';

export type StandingTaskDecisionPhase =
  'approved' | 'executing' | 'executed' | 'rejected' | 'cancelled';

export interface StandingTaskWakeSignalInput {
  nonprofitId: string;
  runKey: string;
  actingUserId: string;
  workItemId: string;
  outcome: 'approved' | 'declined';
  decisionPhase: StandingTaskDecisionPhase;
  payloadSha256: string;
}

export function buildStandingTaskApprovalSignal(input: StandingTaskWakeSignalInput): {
  address: ActorAddress;
  signal: StandingTaskApprovalSignal;
} {
  if (!/^[0-9a-f]{64}$/.test(input.payloadSha256)) {
    throw new Error('StandingTaskActor approval_decided requires 64-char hex payloadSha256');
  }
  return {
    address: {
      kind: 'task',
      nonprofitId: input.nonprofitId,
      key: input.runKey,
    },
    signal: {
      signal: 'approval_decided',
      correlationId: `task_run_resume:${input.runKey}:${input.workItemId}:${input.outcome}:${input.decisionPhase}:${input.payloadSha256}`,
      payload: {
        workItemId: input.workItemId,
        decision: input.outcome === 'approved' ? 'approved' : 'rejected',
        outcome: input.outcome,
        actingUserId: input.actingUserId,
        payloadSha256: input.payloadSha256,
      },
    },
  };
}
