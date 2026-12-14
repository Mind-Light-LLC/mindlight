import React from 'react';
import { colors } from '@styles/tokens';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import type { WhyNowFact, WhyNowSuggestion } from './types';

/**
 * The "Why now" strip: a row of real workspace facts plus up to three curated
 * suggestion chips.
 *
 * Honest by construction. It renders NOTHING when there are no real facts (it
 * returns null, never a placeholder or a fabricated stat). Suggestions are
 * capped at three and only appear alongside real facts; clicking one calls the
 * prefill callback. The caller feeds it only data derived from real @api reads.
 */
export interface WhyNowStripProps {
  facts: WhyNowFact[];
  suggestions?: WhyNowSuggestion[];
  onSelectSuggestion?: (suggestion: WhyNowSuggestion) => void;
  accent?: string;
}

export function WhyNowStrip({
  facts,
  suggestions = [],
  onSelectSuggestion,
  accent = colors.successDark,
}: WhyNowStripProps): JSX.Element | null {
  if (facts.length === 0) return null;

  const visibleSuggestions = suggestions.slice(0, 3);

  return (
    <section aria-label="Why now" data-testid="why-now-strip" style={SECTION_STYLE}>
      <div style={FACTS_ROW_STYLE}>
        {facts.map((fact) => (
          <div key={fact.id} style={FACT_STYLE}>
            <span style={{ ...FACT_VALUE_STYLE, color: accent }}>{fact.value}</span>
            <span style={FACT_LABEL_STYLE}>{fact.label}</span>
          </div>
        ))}
      </div>

      {visibleSuggestions.length > 0 && onSelectSuggestion ? (
        <div style={SUGGESTIONS_ROW_STYLE}>
          {visibleSuggestions.map((suggestion) => (
            <button
              key={suggestion.id}
              type="button"
              onClick={() => onSelectSuggestion(suggestion)}
              title={suggestion.description}
              style={{ ...SUGGESTION_CHIP_STYLE, borderColor: accent, color: accent }}
            >
              {suggestion.label}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

const SECTION_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const FACTS_ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  // Condensed with the sheet on 2026-08-13: these were 2rem numerals in a
  // full-width band above the composer. They now read beside the preview, so
  // they are sized as context rather than as the headline of the screen.
  gap: '0.85rem',
};

const FACT_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.15rem',
};

const FACT_VALUE_STYLE: React.CSSProperties = {
  fontSize: '1.1rem',
  fontWeight: 800,
};

const FACT_LABEL_STYLE: React.CSSProperties = {
  fontSize: '0.72rem',
  color: C.muted,
};

const SUGGESTIONS_ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.5rem',
};

const SUGGESTION_CHIP_STYLE: React.CSSProperties = {
  minHeight: '44px',
  padding: '0.4rem 0.85rem',
  borderRadius: '999px',
  border: '1px solid',
  background: 'transparent',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
};
