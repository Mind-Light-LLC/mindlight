import { isAutoSafeTaskAction } from '../catalog/autoSafeAllowlist';
import type { TaskActionV1 } from '../schema/taskActionTypes';

export type TaskActionExecutionReceiptV1 = {
  v: 1;
  dryRun: boolean;
  steps: Array<{
    stepIndex: number;
    actionKind: string;
    target: string;
    wouldExecute: boolean;
    reason?: string;
  }>;
};

/**
 * v1: `dryRun` only — produces a receipt describing what would run.
 * Live execution will map into `philUiActionBus` / `assistantActions` in a later slice.
 */
export function executeTaskActions(
  actions: TaskActionV1[],
  opts: { dryRun: boolean },
): TaskActionExecutionReceiptV1 {
  if (!opts.dryRun) {
    throw new Error(
      'executeTaskActions: live execution is not implemented; pass { dryRun: true } for previews.',
    );
  }
  const steps = actions.map((a) => {
    const auto = isAutoSafeTaskAction(a);
    return {
      stepIndex: a.stepIndex,
      actionKind: a.actionKind,
      target: a.target,
      wouldExecute: auto,
      reason: auto ? 'auto_safe_read_only' : 'requires_approval_or_write_path',
    };
  });
  return { v: 1, dryRun: true, steps };
}
