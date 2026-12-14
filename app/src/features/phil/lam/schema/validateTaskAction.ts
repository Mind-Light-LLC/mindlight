import { assistantActions } from '@api';
import { TASK_ACTION_SCHEMA_VERSION } from './taskActionVersion';
import type { TaskActionV1 } from './taskActionTypes';
import { isLamActionKind } from '../catalog/actionKinds';
import { hasAssistantActionHandler } from '../catalog/assistantActionAllowlist';
import { isValidNavigateTarget, isValidOpenModalTarget } from '../catalog/targets/navigation';
import { isValidFormPatchTarget, validateFormPatchArgs } from '../catalog/targets/formPatch';
import {
  isValidFetchContextTarget,
  validateFetchContextArgs,
} from '../catalog/targets/fetchContext';
import { expectedRiskForTaskAction, riskIsAcceptable } from '../catalog/riskPolicy';

export type ValidateTaskActionResult =
  { ok: true; action: TaskActionV1 } | { ok: false; errors: string[] };

/**
 * Pure validation for a single TaskAction payload (unknown → typed or errors).
 * Server-side code should mirror rules in `supabase/functions/_shared/lam/` before returning plans to clients.
 */
export function validateTaskAction(raw: unknown): ValidateTaskActionResult {
  const errors: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['TaskAction must be a non-array object'] };
  }

  const o = raw as Record<string, unknown>;

  if (o.taskActionVersion !== TASK_ACTION_SCHEMA_VERSION) {
    errors.push(`taskActionVersion must be ${TASK_ACTION_SCHEMA_VERSION}`);
  }

  const stepIndex = o.stepIndex;
  if (typeof stepIndex !== 'number' || !Number.isInteger(stepIndex) || stepIndex < 0) {
    errors.push('stepIndex must be a non-negative integer');
  }

  const intent = typeof o.intent === 'string' ? o.intent.trim() : '';
  if (!intent) {
    errors.push('intent must be a non-empty string');
  }

  const actionKindRaw = typeof o.actionKind === 'string' ? o.actionKind.trim() : '';
  if (!isLamActionKind(actionKindRaw)) {
    errors.push(
      `actionKind must be one of: navigate | open_modal | assistant_action | form_patch | fetch_context`,
    );
  }

  const target = typeof o.target === 'string' ? o.target.trim() : '';
  if (!target) {
    errors.push('target must be a non-empty string');
  }

  let args: Record<string, unknown> = {};
  if (o.args == null) {
    args = {};
  } else if (typeof o.args === 'object' && !Array.isArray(o.args)) {
    args = o.args as Record<string, unknown>;
  } else {
    errors.push('args must be an object when present');
  }

  const preconditions =
    o.preconditions == null
      ? undefined
      : typeof o.preconditions === 'object' && !Array.isArray(o.preconditions)
        ? (o.preconditions as Record<string, unknown>)
        : undefined;
  if (o.preconditions != null && preconditions === undefined) {
    errors.push('preconditions must be an object when present');
  }

  const groundingRefs =
    o.groundingRefs == null
      ? undefined
      : typeof o.groundingRefs === 'object' && !Array.isArray(o.groundingRefs)
        ? (o.groundingRefs as Record<string, string | null | undefined>)
        : undefined;
  if (o.groundingRefs != null && groundingRefs === undefined) {
    errors.push('groundingRefs must be an object when present');
  }

  const riskRaw = typeof o.risk === 'string' ? o.risk.trim() : '';
  if (riskRaw !== 'read_only' && riskRaw !== 'draft' && riskRaw !== 'commits_on_approve') {
    errors.push('risk must be read_only | draft | commits_on_approve');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const actionKind = actionKindRaw as TaskActionV1['actionKind'];
  const risk = riskRaw as TaskActionV1['risk'];

  if (actionKind === 'navigate' && !isValidNavigateTarget(target)) {
    return { ok: false, errors: [`navigate target "${target}" is not an allowed mode key`] };
  }

  if (actionKind === 'open_modal' && !isValidOpenModalTarget(target)) {
    return {
      ok: false,
      errors: [`open_modal target "${target}" is not in LAM_OPEN_MODAL_TARGETS`],
    };
  }

  if (
    actionKind === 'assistant_action' &&
    !assistantActions.hasAction(target) &&
    !hasAssistantActionHandler(target)
  ) {
    return {
      ok: false,
      errors: [`assistant_action target "${target}" has no handler in assistantActions`],
    };
  }

  if (actionKind === 'form_patch') {
    if (!isValidFormPatchTarget(target)) {
      return {
        ok: false,
        errors: [`form_patch target "${target}" is not in LAM_FORM_PATCH_TARGETS`],
      };
    }
    const patchErr = validateFormPatchArgs(args);
    if (patchErr) {
      return { ok: false, errors: [patchErr] };
    }
  }

  if (actionKind === 'fetch_context') {
    if (!isValidFetchContextTarget(target)) {
      return {
        ok: false,
        errors: [`fetch_context target "${target}" is not in LAM_FETCH_CONTEXT_TARGETS`],
      };
    }
    const ctxErr = validateFetchContextArgs(target, args);
    if (ctxErr) {
      return { ok: false, errors: [ctxErr] };
    }
  }

  const requiredRisk = expectedRiskForTaskAction(actionKind, target);
  if (!riskIsAcceptable(risk, requiredRisk)) {
    return {
      ok: false,
      errors: [
        `risk "${risk}" is too weak for ${actionKind} / "${target}" (requires at least "${requiredRisk}")`,
      ],
    };
  }

  const action: TaskActionV1 = {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: stepIndex as number,
    intent,
    actionKind,
    target,
    args,
    preconditions,
    risk,
    groundingRefs,
  };

  return { ok: true, action };
}
