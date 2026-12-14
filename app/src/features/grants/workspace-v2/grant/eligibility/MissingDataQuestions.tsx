import React from 'react';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';

/**
 * MISSING-DATA QUESTIONS section for the Eligibility stage. Lists the criteria
 * the deterministic engine could not resolve (`needs_review`), each with the
 * plain-language question and the org field(s) that would resolve it, so a human
 * knows exactly what to supply. Honest framing: this is a first-class section,
 * not a hidden failure; it renders nothing when there is nothing to ask.
 *
 * Semantic HTML, sufficient contrast, no fixed widths that break below 360px. No
 * em dashes, no emojis.
 */

/** One unresolved criterion surfaced to the user. */
export interface MissingDataItem {
  criterionLabel: string;
  question: string;
  /** Human labels for the org fields that would resolve the criterion. */
  fieldLabels: string[];
}

export interface MissingDataQuestionsProps {
  items: MissingDataItem[];
}

const sectionStyle: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.85rem',
  padding: '1rem 1.1rem',
};

const MissingDataQuestions: React.FC<MissingDataQuestionsProps> = ({ items }) => {
  if (items.length === 0) return null;

  return (
    <section
      data-testid="missing-data-questions"
      style={sectionStyle}
      aria-label="Missing data questions"
    >
      <h3
        style={{
          margin: 0,
          color: T.muted,
          fontSize: '0.74rem',
          letterSpacing: '0.04em',
          fontWeight: 600,
        }}
      >
        MISSING DATA QUESTIONS
      </h3>
      <p
        style={{
          margin: '0.35rem 0 0.75rem',
          color: T.muted,
          fontSize: '0.8rem',
          lineHeight: 1.45,
        }}
      >
        These criteria could not be resolved automatically. Provide the fields below to complete the
        check.
      </p>
      <ul
        style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.7rem' }}
      >
        {items.map((item, index) => (
          <li
            key={`${item.criterionLabel}-${index}`}
            data-testid="missing-data-item"
            style={{ listStyle: 'none' }}
          >
            <p style={{ margin: 0, color: T.ink, fontSize: '0.88rem', fontWeight: 600 }}>
              {item.criterionLabel}
            </p>
            <p
              style={{
                margin: '0.25rem 0 0',
                color: T.muted,
                fontSize: '0.83rem',
                lineHeight: 1.45,
              }}
            >
              {item.question}
            </p>
            {item.fieldLabels.length > 0 && (
              <p style={{ margin: '0.3rem 0 0', color: T.muted, fontSize: '0.78rem' }}>
                Fields:{' '}
                <span data-testid="missing-data-fields" style={{ color: T.ink }}>
                  {item.fieldLabels.join(', ')}
                </span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default MissingDataQuestions;
