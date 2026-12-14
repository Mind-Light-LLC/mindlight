import { useCallback, useMemo, useRef, useState } from 'react';

export type FormDraftSubmitOutcome = void | null | undefined | { error?: unknown };

export type FormDraftSubmitHandler<TValues extends Record<string, unknown>> = (
  values: TValues,
) => Promise<FormDraftSubmitOutcome> | FormDraftSubmitOutcome;

export interface UseFormDraftResult<TValues extends Record<string, unknown>> {
  values: TValues;
  setField: <K extends keyof TValues>(field: K, value: TValues[K]) => void;
  patchValues: (patch: Partial<TValues>) => void;
  reset: (nextInitialValues?: TValues) => void;
  isDirty: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  submit: (handler: FormDraftSubmitHandler<TValues>) => Promise<boolean>;
}

function areDraftValuesEqual<TValues extends Record<string, unknown>>(
  left: TValues,
  right: TValues,
): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  for (const key of leftKeys) {
    if (!Object.is(left[key], right[key])) {
      return false;
    }
  }
  return true;
}

function formatSubmitError(error: unknown): string {
  if (typeof error === 'string' && error.trim().length > 0) {
    return error.trim();
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const candidate = (error as { message?: unknown }).message;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return 'Could not save changes.';
}

/**
 * Controlled form draft state with dirty tracking, reset, and checked write
 * submission. Inspects `{ error }` envelopes returned by `@api` handlers so
 * write failures never fail silently (UW-01 / UW-02).
 */
export function useFormDraft<TValues extends Record<string, unknown>>(
  initialValues: TValues,
): UseFormDraftResult<TValues> {
  const [baseline, setBaseline] = useState<TValues>(() => ({ ...initialValues }));
  const [values, setValues] = useState<TValues>(() => ({ ...initialValues }));
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const valuesRef = useRef<TValues>(values);
  valuesRef.current = values;

  const baselineRef = useRef<TValues>(baseline);
  baselineRef.current = baseline;

  const setField = useCallback(<K extends keyof TValues>(field: K, value: TValues[K]): void => {
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      valuesRef.current = next;
      return next;
    });
  }, []);

  const patchValues = useCallback((patch: Partial<TValues>): void => {
    setValues((prev) => {
      const next = { ...prev, ...patch };
      valuesRef.current = next;
      return next;
    });
  }, []);

  const reset = useCallback((nextInitialValues?: TValues): void => {
    const target = nextInitialValues ? { ...nextInitialValues } : { ...baselineRef.current };
    if (nextInitialValues) {
      baselineRef.current = target;
      setBaseline(target);
    }
    valuesRef.current = { ...target };
    setValues({ ...target });
    setSubmitError(null);
  }, []);

  const submit = useCallback(async (handler: FormDraftSubmitHandler<TValues>): Promise<boolean> => {
    const snapshot = { ...valuesRef.current };
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const outcome = await handler(snapshot);
      if (outcome && typeof outcome === 'object' && 'error' in outcome && Boolean(outcome.error)) {
        setSubmitError(formatSubmitError(outcome.error));
        return false;
      }
      baselineRef.current = snapshot;
      setBaseline(snapshot);
      return true;
    } catch (caughtError) {
      setSubmitError(formatSubmitError(caughtError));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const isDirty = useMemo(() => !areDraftValuesEqual(values, baseline), [values, baseline]);

  return {
    values,
    setField,
    patchValues,
    reset,
    isDirty,
    isSubmitting,
    submitError,
    submit,
  };
}
