/**
 * Phil headless run barrel. The `task_run` job handler imports from here only.
 * No `any`. No em dashes.
 */

export { runPhilHeadless } from './runPhilHeadless.ts';
export { clampTimeBudgetMs, effectiveHeadlessLevel } from './headlessCeiling.ts';
export {
  allowedHeadlessReads,
  headlessReadAllowed,
  headlessReadGuardFor,
} from './headlessReads.ts';
export type {
  HeadlessLevel,
  HeadlessRunDeps,
  HeadlessRunInput,
  HeadlessRunResult,
  HeadlessStagedAction,
  HeadlessTurnRequest,
} from './headlessTypes.ts';
