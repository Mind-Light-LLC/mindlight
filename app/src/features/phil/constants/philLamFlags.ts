/**
 * Client-side LAM validation gates (Iteration 1 — telemetry + optional strict strip).
 * @see docs/engineering/PHIL_LAM_CONTRACT.md
 */

/** When `1`, validate `artifacts.taskActions` with `validateTaskActionBatch` and attach `runtime.lamClientValidation`. */
export function isPhilLamClientValidationEnabled(): boolean {
  return import.meta.env.VITE_PHIL_LAM_VALIDATE === '1';
}

/**
 * When `1` (requires `VITE_PHIL_LAM_VALIDATE=1`), invalid `taskActions` are replaced with `null`
 * so downstream code never treats them as executable.
 */
export function isPhilLamClientValidationStrict(): boolean {
  return (
    import.meta.env.VITE_PHIL_LAM_VALIDATE === '1' && import.meta.env.VITE_PHIL_LAM_STRICT === '1'
  );
}

/** When `1`, client may dispatch validated `taskActions` (navigate / fetch_context / allowlisted reads). */
export function isPhilLamExecuteEnabled(): boolean {
  return import.meta.env.VITE_PHIL_LAM_EXECUTE === '1';
}

/**
 * When `1`, auto-run only steps passing {@link isAutoSafeTaskAction} after each tactical assistant message.
 * Requires {@link isPhilLamExecuteEnabled}.
 */
export function isPhilLamExecuteAutoSafeEnabled(): boolean {
  return (
    import.meta.env.VITE_PHIL_LAM_EXECUTE === '1' &&
    import.meta.env.VITE_PHIL_LAM_EXECUTE_AUTO_SAFE === '1'
  );
}
