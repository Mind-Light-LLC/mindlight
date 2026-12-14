import { TASK_ACTION_SCHEMA_VERSION } from './taskActionVersion.ts';
import { validateTaskActionBatch } from './validateTaskActionBatch.ts';

export type LamServerTelemetryV1 = {
  v: 1;
  at: string;
  outcome: 'absent' | 'null' | 'not_array' | 'ok' | 'invalid';
  taskActionSchemaVersion: typeof TASK_ACTION_SCHEMA_VERSION;
  stepCount?: number;
  errors?: string[];
  failedIndex?: number;
  /** Server always strips invalid executable steps (strict). */
  strict: true;
};

/**
 * Validates `taskActions` before serializing the Phil Edge response.
 * Invalid or malformed batches are replaced with `null`; telemetry is attached for traces / metadata.
 */
export function sanitizeTaskActionsForEnvelope(raw: unknown): {
  taskActions: unknown;
  telemetry: LamServerTelemetryV1;
} {
  const at = new Date().toISOString();
  if (raw === undefined) {
    return {
      taskActions: undefined,
      telemetry: {
        v: 1,
        at,
        outcome: 'absent',
        taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
        strict: true,
      },
    };
  }
  if (raw === null) {
    return {
      taskActions: null,
      telemetry: {
        v: 1,
        at,
        outcome: 'null',
        taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
        strict: true,
      },
    };
  }
  if (!Array.isArray(raw)) {
    return {
      taskActions: null,
      telemetry: {
        v: 1,
        at,
        outcome: 'not_array',
        taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
        errors: ['taskActions must be an array when present'],
        strict: true,
      },
    };
  }

  const batch = validateTaskActionBatch(raw);
  if (batch.ok === false) {
    return {
      taskActions: null,
      telemetry: {
        v: 1,
        at,
        outcome: 'invalid',
        taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
        errors: batch.errors,
        failedIndex: batch.index,
        strict: true,
      },
    };
  }

  return {
    taskActions: batch.actions,
    telemetry: {
      v: 1,
      at,
      outcome: 'ok',
      taskActionSchemaVersion: TASK_ACTION_SCHEMA_VERSION,
      stepCount: batch.actions.length,
      strict: true,
    },
  };
}
