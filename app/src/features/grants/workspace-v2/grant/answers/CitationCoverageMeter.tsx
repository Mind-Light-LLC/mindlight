import React from 'react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANT_TYPE,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  SUCCESS_SOFT,
} from '../../grantWorkspaceTokens';
import type { CitationCoverage, QuestionCoverage } from './citationCoverageModel';

/**
 * Compact Sources status strip at the top of the Answer Studio: shows in one
 * calm row which answers rest on a workspace record and which still need one,
 * without repeating multi-line question prompts above the editor.
 */

export interface CitationCoverageMeterProps {
  coverage: CitationCoverage;
  /** Question id to the title shown on its card. Missing ids fall back to the id. */
  titles?: ReadonlyMap<string, string>;
  /** Optional jump handler when the writer clicks an uncited question chip. */
  onSelectQuestion?: (questionId: string) => void;
  /** When true, renders as a single inline status pill without the full box. */
  compact?: boolean;
}

function dotColor(question: QuestionCoverage): string {
  if (!question.answered) return SECTION_STATUS_COLORS.not_started;
  return question.cited ? SECTION_STATUS_COLORS.done : SECTION_STATUS_COLORS.drafting;
}

function summaryFor(coverage: CitationCoverage): string {
  const { answeredCount, citedAnsweredCount } = coverage;
  if (answeredCount === 0) {
    return 'Nothing to back yet. Once you answer a question, this shows which answers rest on your records.';
  }
  if (citedAnsweredCount === 0) {
    return `${answeredCount} answered, none backed by a record yet.`;
  }
  if (citedAnsweredCount === answeredCount) {
    return answeredCount === 1
      ? 'Your answer is backed by a record.'
      : `All ${answeredCount} answers are backed by a record.`;
  }
  return `${citedAnsweredCount} of ${answeredCount} answers backed by a record.`;
}

const CitationCoverageMeter: React.FC<CitationCoverageMeterProps> = ({
  coverage,
  titles,
  onSelectQuestion,
  compact = false,
}) => {
  const { perQuestion, uncitedAnsweredIds } = coverage;

  if (compact) {
    const allCited =
      coverage.answeredCount > 0 && coverage.citedAnsweredCount === coverage.answeredCount;
    return (
      <section
        aria-label="Sources"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          height: 26,
          padding: '0 10px',
          borderRadius: 999,
          background: allCited ? SUCCESS_SOFT : (SECTION_STATUS_SOFT.drafting ?? T.bgSurface),
          color: allCited ? SECTION_STATUS_COLORS.done : SECTION_STATUS_COLORS.drafting,
          fontSize: 11.5,
          fontWeight: 600,
        }}
      >
        <p role="status" style={{ margin: 0, fontSize: 11.5, fontWeight: 600 }}>
          {summaryFor(coverage)}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Sources"
      style={{
        background: T.bgSurface,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '0.75rem',
        padding: '0.55rem 0.85rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.4rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <h5
            style={{
              ...GRANT_TYPE.eyebrow,
              color: T.ink,
              margin: 0,
              flexShrink: 0,
            }}
          >
            Sources
          </h5>
          <span aria-hidden="true" style={{ color: T.muted, fontSize: '0.75rem' }}>
            ·
          </span>
          <p role="status" style={{ ...GRANT_TYPE.meta, color: T.muted, margin: 0 }}>
            {summaryFor(coverage)}
          </p>
        </div>

        {perQuestion.length > 0 ? (
          <span aria-hidden="true" style={{ display: 'inline-flex', gap: '0.3rem', flexShrink: 0 }}>
            {perQuestion.map((question) => (
              <span
                key={question.questionId}
                style={{
                  width: '0.5rem',
                  height: '0.5rem',
                  borderRadius: '999px',
                  background: dotColor(question),
                }}
              />
            ))}
          </span>
        ) : null}
      </div>

      {uncitedAnsweredIds.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span style={{ ...GRANT_TYPE.meta, color: T.muted, flexShrink: 0 }}>Not backed yet:</span>
          <ul
            aria-label="Answers not yet backed by a record"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.35rem',
            }}
          >
            {uncitedAnsweredIds.map((id) => {
              const label = titles?.get(id) ?? id;
              const chipStyle: React.CSSProperties = {
                ...GRANT_TYPE.meta,
                background: SECTION_STATUS_SOFT.drafting ?? T.card,
                color: SECTION_STATUS_COLORS.drafting,
                border: '1px solid rgba(199, 138, 42, 0.24)',
                borderRadius: '999px',
                padding: '0.12rem 0.6rem',
                fontWeight: 600,
                maxWidth: '17rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'inline-block',
              };
              return (
                <li key={id} style={{ display: 'inline-flex' }}>
                  {onSelectQuestion ? (
                    <button
                      type="button"
                      onClick={() => onSelectQuestion(id)}
                      title={label}
                      style={{ ...chipStyle, cursor: 'pointer', fontFamily: T.font }}
                    >
                      {label}
                    </button>
                  ) : (
                    <span title={label} style={chipStyle}>
                      {label}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};

export default CitationCoverageMeter;
