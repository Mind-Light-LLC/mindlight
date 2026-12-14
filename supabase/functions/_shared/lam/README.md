/\*\*

- Server-side LAM validation (Mind Light / Phil).
-
- Mirrors client rules in `src/features/phil/lam/schema/`. **Dual-update rule:** when you
- change client catalogs or validation, update this tree in the same PR (or before prod Edge deploy).
-
- Modules:
- - `taskActionVersion.ts`, `lamActionKinds.ts`, `lamTaskActionTypes.ts`
- - `navigateModeKeys.ts`, `modalTargets.ts`, `formPatchTargets.ts`, `fetchContextTargets.ts`
- - `assistantActionAllowlist.ts` — sync with `actionHandlersRegistry.ts` / handler modules
- - `riskPolicy.ts` — sync with `assistantActionMetadata.ts` WRITE_ACTIONS
- - `validateTaskAction.ts`, `validateTaskActionBatch.ts`
- - `sanitizeTaskActionsForEnvelope.ts` — strict strip before API response
- - `applyLamServerGate.ts` — mutates `workflowResponse` + phaseSummary (was used by the retired `phil-api`)
-
- Tests: `supabase/functions/tests/lam-validate-task-action.test.ts`
  \*/
