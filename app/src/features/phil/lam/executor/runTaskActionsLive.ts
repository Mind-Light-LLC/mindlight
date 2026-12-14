import { assistantActions } from '@api/domains/assistantActions';
import { WRITE_ACTIONS } from '@api/domains/assistantActionMetadata';
import { isAlwaysExecutableTaskAction, isAutoSafeTaskAction } from '../catalog/autoSafeAllowlist';
import { isLamAutoExecAssistantAction } from '../catalog/lamAutoExecAssistantActions';
import { expectedRiskForTaskAction, riskIsAcceptable } from '../catalog/riskPolicy';
import type { TaskActionV1 } from '../schema/taskActionTypes';
import { validateTaskActionBatch } from '../schema/validateTaskActionBatch';
import { approvedWriteFor, runApprovedWriteStep } from './approvedWriteStep';
import type {
  LamExecutionReceiptV2,
  LamStepReceiptV2,
  TaskActionRunnerDeps,
} from './taskActionRunnerDeps';

/**
 * `navigate_only` is the unflagged floor: it runs the steps Phil's own tool
 * contract already promised the user (see `isAlwaysExecutableTaskAction`) and
 * skips everything else. `auto_safe_only` is the wider set the auto-safe flag
 * opts into.
 */
export type RunTaskActionsLiveMode = 'apply_plan' | 'auto_safe_only' | 'navigate_only';

export type RunTaskActionsLiveOpts = {
  mode: RunTaskActionsLiveMode;
  /** True when the user clicked “Apply plan”. Required for non-auto-safe steps (except policy blocks). */
  explicitUserConfirmed?: boolean;
  deps: TaskActionRunnerDeps;
};

function pushReceipt(
  steps: LamStepReceiptV2[],
  partial: Omit<LamStepReceiptV2, 'status'> & { status: LamStepReceiptV2['status'] },
) {
  steps.push(partial);
}

/**
 * Executes validated `TaskActionV1[]` on the client via dashboard navigation + allowlisted read-only assistant actions.
 * Writes (`WRITE_ACTIONS`) stay blocked, with one dark exception: an approved
 * `commits_on_approve` step the server can approve goes to `approve-staged-write`
 * when the host supplies `deps.approveWrite` (`phil.action_receipts`) and the run
 * is an explicitly confirmed `apply_plan` (`approvedWriteStep.ts`).
 */
export async function runTaskActionsLive(
  rawActions: unknown[],
  opts: RunTaskActionsLiveOpts,
): Promise<LamExecutionReceiptV2> {
  const startedAt = new Date().toISOString();
  const stepsOut: LamStepReceiptV2[] = [];

  const batch = validateTaskActionBatch(rawActions);
  if (batch.ok === false) {
    const finishedAt = new Date().toISOString();
    return {
      v: 2,
      dryRun: false,
      mode: opts.mode,
      startedAt,
      finishedAt,
      steps: [
        {
          stepIndex: -1,
          actionKind: 'validation',
          target: 'batch',
          status: 'error',
          detail: batch.errors.join('; '),
        },
      ],
    };
  }

  const actions = batch.actions;
  const approvedByUser = opts.mode === 'apply_plan' && opts.explicitUserConfirmed === true;

  for (const action of actions) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (opts.mode === 'navigate_only' && !isAlwaysExecutableTaskAction(action)) {
      pushReceipt(stepsOut, {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'skipped',
        detail: 'navigate_only_mode',
        durationMs: Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        ),
      });
      continue;
    }

    if (opts.mode === 'auto_safe_only' && !isAutoSafeTaskAction(action)) {
      pushReceipt(stepsOut, {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'skipped',
        detail: 'auto_safe_only_mode',
        durationMs: Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        ),
      });
      continue;
    }

    if (opts.mode === 'apply_plan' && !opts.explicitUserConfirmed) {
      pushReceipt(stepsOut, {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'skipped',
        detail: 'requires_apply_plan_confirmation',
        durationMs: Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        ),
      });
      continue;
    }

    const requiredRisk = expectedRiskForTaskAction(action.actionKind, action.target);
    if (!riskIsAcceptable(action.risk, requiredRisk)) {
      pushReceipt(stepsOut, {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'blocked',
        detail: `risk_too_weak_need_${requiredRisk}`,
        durationMs: Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        ),
      });
      continue;
    }

    const stepResult = await dispatchOneStep(action, opts.deps, approvedByUser);
    pushReceipt(stepsOut, {
      ...stepResult,
      durationMs: Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
      ),
    });
  }

  const finishedAt = new Date().toISOString();
  return {
    v: 2,
    dryRun: false,
    mode: opts.mode,
    startedAt,
    finishedAt,
    steps: stepsOut,
  };
}

async function dispatchOneStep(
  action: TaskActionV1,
  deps: TaskActionRunnerDeps,
  approvedByUser: boolean,
): Promise<Omit<LamStepReceiptV2, 'durationMs'>> {
  try {
    if (action.actionKind === 'navigate') {
      if (deps.canNavigate && !deps.canNavigate(action.target)) {
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'blocked',
          detail: 'navigate_not_allowed_for_workspace',
        };
      }
      deps.navigate(action.target, action.intent);
      return {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'ok',
        detail: 'dispatched_navigate',
      };
    }

    if (action.actionKind === 'fetch_context') {
      if (action.target === 'conversation_summary') {
        if (!deps.fetchConversationSummary) {
          return {
            stepIndex: action.stepIndex,
            actionKind: action.actionKind,
            target: action.target,
            status: 'skipped',
            detail: 'no_fetchConversationSummary_dep',
          };
        }
        const maxChars =
          typeof action.args.maxChars === 'number' && Number.isFinite(action.args.maxChars)
            ? action.args.maxChars
            : undefined;
        const text = await deps.fetchConversationSummary({ maxChars });
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'ok',
          detail: `chars_${text.length}`,
        };
      }
      if (action.target === 'navigation_context') {
        if (!deps.fetchNavigationContext) {
          return {
            stepIndex: action.stepIndex,
            actionKind: action.actionKind,
            target: action.target,
            status: 'skipped',
            detail: 'no_fetchNavigationContext_dep',
          };
        }
        await deps.fetchNavigationContext();
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'ok',
          detail: 'snapshot_ok',
        };
      }
      return {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'skipped',
        detail: 'unknown_fetch_target',
      };
    }

    if (action.actionKind === 'assistant_action') {
      const name = action.target.trim();
      if (WRITE_ACTIONS.has(name)) {
        const approveWrite = approvedWriteFor(action, deps, approvedByUser);
        if (approveWrite) return runApprovedWriteStep(action, { ...deps, approveWrite });
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'blocked',
          detail: 'write_action_not_executed_v1',
        };
      }
      if (!isLamAutoExecAssistantAction(name)) {
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'skipped',
          detail: 'not_on_lam_auto_exec_allowlist',
        };
      }

      const result = await assistantActions.execute(
        name,
        action.args,
        deps.nonprofitId,
        {
          ...deps.auditContext,
          assistantKey: deps.auditContext.assistantKey ?? 'phil',
        },
        { fromAiToolSuggestion: true },
      );

      return {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: result.success ? 'ok' : 'error',
        detail: result.success ? 'executed' : result.message?.slice(0, 500),
      };
    }

    if (action.actionKind === 'open_modal') {
      if (!deps.openModal) {
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'skipped',
          detail: 'no_openModal_dep',
        };
      }
      const handled = await deps.openModal(action.target, action.args, action.intent);
      if (handled === false) {
        return {
          stepIndex: action.stepIndex,
          actionKind: action.actionKind,
          target: action.target,
          status: 'skipped',
          detail: 'open_modal_not_handled',
        };
      }
      return {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'ok',
        detail: 'dispatched_open_modal',
      };
    }

    if (action.actionKind === 'form_patch') {
      return {
        stepIndex: action.stepIndex,
        actionKind: action.actionKind,
        target: action.target,
        status: 'skipped',
        detail: 'not_implemented_v1',
      };
    }

    return {
      stepIndex: action.stepIndex,
      actionKind: action.actionKind,
      target: action.target,
      status: 'skipped',
      detail: 'unknown_action_kind',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      stepIndex: action.stepIndex,
      actionKind: action.actionKind,
      target: action.target,
      status: 'error',
      detail: msg.slice(0, 500),
    };
  }
}
