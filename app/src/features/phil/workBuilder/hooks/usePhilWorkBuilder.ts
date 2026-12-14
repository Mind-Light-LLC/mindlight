import { useCallback, useMemo, useState } from 'react';
import type { PhilWorkBuilderDefinition, PhilWorkBuilderSubmitState } from '../types';
import { useWorkBuilderExtraction } from './useWorkBuilderExtraction';
import {
  getInitialWorkBuilderValues,
  getMissingRequiredFieldIds,
} from '../utils/workBuilderFields';
import { buildProgramCreatePayload } from '../utils/programPayload';

export function usePhilWorkBuilder(
  definition: PhilWorkBuilderDefinition,
  seedValues: Record<string, unknown> = {},
) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    getInitialWorkBuilderValues(definition, seedValues),
  );
  const [activeSectionId, setActiveSectionId] = useState(definition.sections[0]?.id ?? '');
  const [submitState, setSubmitState] = useState<PhilWorkBuilderSubmitState>('idle');
  const [error, setError] = useState<string | null>(null);
  const { suggestions, extractFromSource, markSuggestionAccepted } =
    useWorkBuilderExtraction(definition);

  const missingRequiredFieldIds = useMemo(
    () => getMissingRequiredFieldIds(definition, values),
    [definition, values],
  );

  const updateValue = useCallback((fieldId: string, value: string) => {
    setError(null);
    setValues((prev) => ({ ...prev, [fieldId]: value }));
  }, []);

  const acceptSuggestion = useCallback(
    (fieldId: string, value: string) => {
      updateValue(fieldId, value);
      markSuggestionAccepted(fieldId);
    },
    [markSuggestionAccepted, updateValue],
  );

  const buildActionPayload = useCallback(() => {
    if (definition.objectType === 'program') {
      return buildProgramCreatePayload(values);
    }
    return { ...values, workBuilderVersion: 2, objectType: definition.objectType };
  }, [definition.objectType, values]);

  return {
    values,
    activeSectionId,
    setActiveSectionId,
    submitState,
    setSubmitState,
    error,
    setError,
    suggestions,
    missingRequiredFieldIds,
    updateValue,
    acceptSuggestion,
    extractFromSource,
    buildActionPayload,
  };
}
