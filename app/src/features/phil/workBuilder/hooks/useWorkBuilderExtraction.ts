import { useCallback, useState } from 'react';
import type { PhilWorkBuilderDefinition, PhilWorkBuilderSuggestion } from '../types';
import { getWorkBuilderFields } from '../utils/workBuilderFields';

function firstMatch(source: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (match?.[1]) return match[1].trim().slice(0, 1200);
  }
  return '';
}

export function useWorkBuilderExtraction(definition: PhilWorkBuilderDefinition) {
  const [suggestions, setSuggestions] = useState<PhilWorkBuilderSuggestion[]>([]);

  const extractFromSource = useCallback(
    (sourceText: string) => {
      const source = sourceText.trim();
      if (!source) {
        setSuggestions([]);
        return;
      }

      const fields = getWorkBuilderFields(definition).filter(
        (field) => field.extractableFromDocument,
      );
      const next: PhilWorkBuilderSuggestion[] = [];
      for (const field of fields) {
        const value = firstMatch(source, [
          new RegExp(`${field.label}\\s*[:\\-]\\s*([^\\n]+)`, 'i'),
          new RegExp(`${field.id}\\s*[:\\-]\\s*([^\\n]+)`, 'i'),
        ]);
        if (value) {
          next.push({
            fieldId: field.id,
            value,
            confidence: 0.72,
            sourceSnippet: value,
            accepted: false,
          });
        }
      }

      setSuggestions(next);
    },
    [definition],
  );

  const markSuggestionAccepted = useCallback((fieldId: string) => {
    setSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.fieldId === fieldId ? { ...suggestion, accepted: true } : suggestion,
      ),
    );
  }, []);

  return { suggestions, extractFromSource, markSuggestionAccepted };
}
