import type { TaskActionV1 } from './taskActionTypes';
import { validateTaskAction, type ValidateTaskActionResult } from './validateTaskAction';

export type ValidateTaskActionBatchResult =
  { ok: true; actions: TaskActionV1[] } | { ok: false; errors: string[]; index?: number };

function prefixErrors(
  result: Extract<ValidateTaskActionResult, { ok: false }>,
  index: number,
): string[] {
  return result.errors.map((e) => `[step ${index}] ${e}`);
}

/**
 * Validates a non-empty array of TaskActions: each item passes {@link validateTaskAction},
 * `stepIndex` values are unique, and indices are contiguous `0 .. n-1` when sorted.
 */
export function validateTaskActionBatch(raw: unknown): ValidateTaskActionBatchResult {
  if (!Array.isArray(raw)) {
    return { ok: false, errors: ['TaskAction batch must be an array'] };
  }
  if (raw.length === 0) {
    return { ok: false, errors: ['TaskAction batch must be non-empty'] };
  }

  const actions: TaskActionV1[] = [];
  const seen = new Set<number>();

  for (let i = 0; i < raw.length; i++) {
    const one = validateTaskAction(raw[i]);
    if (one.ok === false) {
      return { ok: false, errors: prefixErrors(one, i), index: i };
    }
    if (seen.has(one.action.stepIndex)) {
      return {
        ok: false,
        errors: [`[step ${i}] duplicate stepIndex ${one.action.stepIndex}`],
        index: i,
      };
    }
    seen.add(one.action.stepIndex);
    actions.push(one.action);
  }

  const sorted = [...actions].sort((a, b) => a.stepIndex - b.stepIndex);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].stepIndex !== i) {
      return {
        ok: false,
        errors: [
          `stepIndex must be contiguous from 0; expected index ${i}, found stepIndex ${sorted[i].stepIndex}`,
        ],
      };
    }
  }

  return { ok: true, actions: sorted };
}
