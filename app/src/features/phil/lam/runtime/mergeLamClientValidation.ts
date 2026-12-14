import {
  isPhilLamClientValidationEnabled,
  isPhilLamClientValidationStrict,
} from '../../constants/philLamFlags';
import { TASK_ACTION_SCHEMA_VERSION } from '../schema/taskActionVersion';
import { validateTaskActionBatch } from '../schema/validateTaskActionBatch';

export type LamClientTelemetryV1 = {
  v: 1;
  at: string;
  strict: boolean;
  outcome: 'not_array' | 'ok' | 'invalid';
  taskActionSchemaVersion: typeof TASK_ACTION_SCHEMA_VERSION;
  stepCount?: number;
  errors?: string[];
  failedIndex?: number;
};

type ArtifactsBag = Record<string, unknown>;

export type PhilEnvelopeLike = {
  artifacts: ArtifactsBag;
  runtime?: unknown | null;
};

function mergeRuntime(
  existing: unknown | null | undefined,
  lam: LamClientTelemetryV1,
): Record<string, unknown> {
  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  return { ...base, lamClientValidation: lam };
}

/**
 * When `VITE_PHIL_LAM_VALIDATE=1`, validates `artifacts.taskActions` when it is a non-null value.
 * Attaches `runtime.lamClientValidation` (telemetry) for arrays only. With `VITE_PHIL_LAM_STRICT=1`, clears invalid arrays to `null`.
 * When `taskActions` is `null`, returns the envelope unchanged (no telemetry — avoids noise on most turns).
 */
export function mergeLamClientValidation<T extends PhilEnvelopeLike>(envelope: T): T {
  if (!isPhilLamClientValidationEnabled()) {
    return envelope;
  }

  const artifacts = envelope.artifacts;
  if (!Object.prototype.hasOwnProperty.call(artifacts, 'taskActions')) {
    return envelope;
  }

  const strict = isPhilLamClientValidationStrict();
  const at = new Date().toISOString();
  const raw = artifacts.taskActions;

  /** No steps to validate — skip telemetry (avoids noise when the envelope always defines `taskActions: null`). */
  if (raw == null) {
    return envelope;
  }

  if (!Array.isArray(raw)) {
    const telemetry: LamClientTelemetryV1 = {
      v: 1,
      at,
      strict,
      outcome: 'not_array',
      taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
      errors: ['taskActions must be an array when present'],
    };
    const nextArtifacts = strict ? { ...artifacts, taskActions: null } : artifacts;
    return {
      ...envelope,
      artifacts: nextArtifacts,
      runtime: mergeRuntime(envelope.runtime, telemetry),
    };
  }

  const batch = validateTaskActionBatch(raw);
  if (batch.ok === false) {
    const telemetry: LamClientTelemetryV1 = {
      v: 1,
      at,
      strict,
      outcome: 'invalid',
      taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
      errors: batch.errors,
      failedIndex: batch.index,
    };
    const nextArtifacts = strict ? { ...artifacts, taskActions: null } : artifacts;
    return {
      ...envelope,
      artifacts: nextArtifacts,
      runtime: mergeRuntime(envelope.runtime, telemetry),
    };
  }

  const telemetry: LamClientTelemetryV1 = {
    v: 1,
    at,
    strict,
    outcome: 'ok',
    taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
    stepCount: batch.actions.length,
  };

  return {
    ...envelope,
    artifacts: { ...artifacts, taskActions: batch.actions },
    runtime: mergeRuntime(envelope.runtime, telemetry),
  };
}
