import type { LamServerTelemetryV1 } from './sanitizeTaskActionsForEnvelope.ts';
import { sanitizeTaskActionsForEnvelope } from './sanitizeTaskActionsForEnvelope.ts';

function safePhaseArray(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Array<
    Record<string, unknown>
  >;
}

/**
 * Applies server-side LAM validation to `workflowResponse.taskActions`, strips invalid steps,
 * appends `phaseSummary` rows for observability, and returns telemetry for `metadata` / client runtime.
 */
export function applyLamServerGateToWorkflowResponse(workflowResponse: Record<string, any>): {
  runtimeAddition: Record<string, unknown>;
  lamTelemetry: LamServerTelemetryV1 | null;
} {
  const phaseSummary = safePhaseArray(workflowResponse.phaseSummary);
  let lamTelemetry: LamServerTelemetryV1 | null = null;
  let runtimeAddition: Record<string, unknown> = {};

  if (Object.prototype.hasOwnProperty.call(workflowResponse, 'taskActions')) {
    const { taskActions, telemetry } = sanitizeTaskActionsForEnvelope(workflowResponse.taskActions);
    workflowResponse.taskActions = taskActions === undefined ? null : taskActions;
    lamTelemetry = telemetry;
    runtimeAddition = { lamServerValidation: telemetry };
    if (telemetry.outcome !== 'absent') {
      const ok = telemetry.outcome === 'ok';
      phaseSummary.push({
        phase: 'lam_task_actions',
        status: ok ? 'ok' : 'rejected',
        label:
          telemetry.outcome === 'ok'
            ? `LAM validated ${telemetry.stepCount ?? 0} task action(s)`
            : `LAM rejected task actions (${telemetry.outcome})`,
      });
    }
  }

  if (
    workflowResponse.taskPlan != null &&
    typeof workflowResponse.taskPlan === 'object' &&
    !Array.isArray(workflowResponse.taskPlan)
  ) {
    phaseSummary.push({
      phase: 'lam_task_plan',
      status: 'ok',
      label: 'Structured task plan present',
    });
  }

  workflowResponse.phaseSummary = phaseSummary;
  return { runtimeAddition, lamTelemetry };
}
