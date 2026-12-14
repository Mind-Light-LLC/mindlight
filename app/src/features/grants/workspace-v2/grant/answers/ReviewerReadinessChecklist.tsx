import React, { useMemo } from 'react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANT_TYPE,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  SUCCESS_SOFT,
} from '../../grantWorkspaceTokens';
import { buildReadinessResult, type LexiconChip } from './readinessModel';

/**
 * What a reviewer tends to look for in an answer to THIS kind of question.
 *
 * Honest framing is the entire contract of this component:
 *   - The checks are suggestions drawn from grant-writing methodology, not
 *     requirements, not a score, and not a guarantee of funding. Said once, in
 *     plain words, under the heading.
 *   - "Done" and "Add" are hints from keyword overlap, never a verdict that the
 *     answer is correct or complete.
 *   - An uncovered section renders an honest empty state instead of inventing
 *     checks.
 *
 * All derivation is in the pure `readinessModel`; this file only renders.
 */

export interface ReviewerReadinessChecklistProps {
  questionText: string;
  answerText: string;
  /** Whether THIS answer is written and backed; when provided, one summary line renders. */
  coverage?: { answered: boolean; cited: boolean } | null;
}

const marker = (present: boolean): { label: string; bg: string; fg: string } =>
  present
    ? { label: 'Done', bg: SUCCESS_SOFT, fg: SECTION_STATUS_COLORS.done }
    : {
        label: 'Add',
        bg: SECTION_STATUS_SOFT.drafting ?? T.bgSurface,
        fg: SECTION_STATUS_COLORS.drafting,
      };

const pill: React.CSSProperties = {
  ...GRANT_TYPE.meta,
  borderRadius: '999px',
  padding: '0.1rem 0.55rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
};

function LexiconChipPill({ chip }: { chip: LexiconChip }): React.ReactElement {
  const m = marker(chip.present);
  return (
    <span title={chip.definition} style={{ ...pill, background: m.bg, color: m.fg }}>
      {chip.term}
      <span style={{ fontWeight: 400, marginLeft: '0.3rem' }}>{chip.present ? 'used' : 'try'}</span>
    </span>
  );
}

const ReviewerReadinessChecklist: React.FC<ReviewerReadinessChecklistProps> = ({
  questionText,
  answerText,
  coverage = null,
}) => {
  const result = useMemo(
    () => buildReadinessResult(questionText, answerText),
    [questionText, answerText],
  );

  return (
    <section
      aria-label="Reviewer suggestions"
      style={{
        background: T.bgSurface,
        borderRadius: '0.85rem',
        padding: '0.8rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
        <h5 style={{ ...GRANT_TYPE.heading, color: T.ink, margin: 0 }}>
          Before a reviewer reads this
        </h5>
        <p style={{ ...GRANT_TYPE.meta, color: T.muted, margin: 0 }}>
          How strong answers to this kind of question tend to read. Suggestions, not requirements.
        </p>
      </div>

      {coverage && coverage.answered && (
        <p style={{ ...GRANT_TYPE.meta, color: T.muted, margin: 0 }}>
          {coverage.cited
            ? 'A record from your workspace backs this answer.'
            : 'No record backs this answer yet. Insert one from Your records.'}
        </p>
      )}

      {result.covered ? (
        <ul
          aria-label="Suggestions"
          style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}
        >
          {result.checks.map((check) => {
            const m = marker(check.present);
            return (
              <li key={check.id} style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span aria-hidden="true" style={{ ...pill, background: m.bg, color: m.fg }}>
                  {m.label}
                </span>
                <span style={{ ...GRANT_TYPE.meta, color: T.ink }}>{check.suggestion}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p role="status" style={{ ...GRANT_TYPE.meta, color: T.muted, margin: 0 }}>
          No specific suggestions for this question. Answer it directly and back each claim with a
          record.
        </p>
      )}

      {result.chips.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={{ ...GRANT_TYPE.meta, color: T.muted }}>Words reviewers expect here</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {result.chips.map((chip) => (
              <LexiconChipPill key={chip.key} chip={chip} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default ReviewerReadinessChecklist;
