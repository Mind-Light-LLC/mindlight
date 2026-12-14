/**
 * Phil LAM: public surface for TaskAction IR + validation.
 * @see ./README.md for folder standard.
 */
export { TASK_ACTION_SCHEMA_VERSION } from './schema/taskActionVersion';
export type { LamActionKind, LamRiskClass, TaskActionV1 } from './schema/taskActionTypes';
export type {
  GrantApprovalActionPayload,
  GrantApprovalDraftAction,
  GrantApprovalReviewerRole,
  GrantApprovalDecision,
} from './schema/taskActionTypes';
export { validateTaskAction, type ValidateTaskActionResult } from './schema/validateTaskAction';
export {
  validateGrantApprovalPayload,
  type ValidateGrantApprovalPayloadResult,
} from './schema/validateGrantApprovalPayload';
export {
  validateTaskActionBatch,
  type ValidateTaskActionBatchResult,
} from './schema/validateTaskActionBatch';
export { LAM_ACTION_KINDS, isLamActionKind } from './catalog/actionKinds';
export { expectedRiskForTaskAction, riskIsAcceptable } from './catalog/riskPolicy';
export {
  LAM_NAVIGATE_MODE_KEYS,
  LAM_NAVIGATE_TARGETS,
  isValidNavigateTarget,
  isValidOpenModalTarget,
  navigateTargetRoot,
} from './catalog/targets/navigation';
export { LAM_OPEN_MODAL_TARGETS } from './catalog/targets/modals';
export { LAM_FORM_PATCH_TARGETS } from './catalog/targets/formPatch';
export { LAM_FETCH_CONTEXT_TARGETS } from './catalog/targets/fetchContext';
export {
  isAlwaysExecutableTaskAction,
  isAutoSafeTaskAction,
  rawTaskActionsNeedExecuteFlag,
} from './catalog/autoSafeAllowlist';
export {
  executeTaskActions,
  type TaskActionExecutionReceiptV1,
} from './executor/executeTaskActions';
export {
  mergeLamClientValidation,
  type LamClientTelemetryV1,
  type PhilEnvelopeLike,
} from './runtime/mergeLamClientValidation';
export {
  LAM_AUTO_EXEC_ASSISTANT_ACTIONS,
  isLamAutoExecAssistantAction,
} from './catalog/lamAutoExecAssistantActions';
export {
  runTaskActionsLive,
  type RunTaskActionsLiveMode,
  type RunTaskActionsLiveOpts,
} from './executor/runTaskActionsLive';
export type {
  TaskActionRunnerDeps,
  LamExecutionReceiptV2,
  LamStepReceiptV2,
  LamStepReceiptStatus,
} from './executor/taskActionRunnerDeps';
