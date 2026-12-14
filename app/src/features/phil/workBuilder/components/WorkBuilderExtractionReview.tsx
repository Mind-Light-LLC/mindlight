import { brand } from '@styles/palette';
import { accentGlass } from '@styles/accentGlass';
import React from 'react';
import type { PhilWorkBuilderSuggestion } from '../types';

type WorkBuilderExtractionReviewProps = {
  suggestions: PhilWorkBuilderSuggestion[];
  onAccept: (fieldId: string, value: string) => void;
};

export function WorkBuilderExtractionReview({
  suggestions,
  onAccept,
}: WorkBuilderExtractionReviewProps) {
  if (suggestions.length === 0) return null;

  return (
    <div
      style={{
        border: '1px solid rgba(139,108,47,0.22)',
        borderRadius: 14,
        padding: '0.85rem',
        background: 'rgba(212,175,55,0.08)',
        display: 'grid',
        gap: '0.55rem',
      }}
    >
      <div
        style={{
          fontSize: '0.72rem',
          fontWeight: 900,
          color: 'var(--ml-color-text-muted, #8B6C2F)',
        }}
      >
        DOCUMENT SUGGESTIONS
      </div>
      {suggestions.map((suggestion) => (
        <div key={suggestion.fieldId} style={{ display: 'flex', gap: '0.6rem' }}>
          <div
            style={{
              flex: 1,
              fontSize: '0.74rem',
              color: 'var(--ml-color-text-muted, #475569)',
              lineHeight: 1.45,
            }}
          >
            <strong>{suggestion.fieldId}</strong>: {suggestion.value}
          </div>
          <button
            type="button"
            onClick={() => onAccept(suggestion.fieldId, suggestion.value)}
            disabled={suggestion.accepted}
            style={{
              border: 'none',
              borderRadius: 8,
              padding: '0.35rem 0.55rem',
              background: String(accentGlass(brand.gold).background),
              color: '#fff',
              fontSize: '0.68rem',
              fontWeight: 800,
              cursor: suggestion.accepted ? 'default' : 'pointer',
            }}
          >
            {suggestion.accepted ? 'Added' : 'Use'}
          </button>
        </div>
      ))}
    </div>
  );
}
