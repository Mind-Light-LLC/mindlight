import React from 'react';
import {
  GRANT_TYPE,
  GRANT_WORKSPACE_TOKENS as T,
  SECTION_STATUS_COLORS,
} from '../../grantWorkspaceTokens';
import type { AnswerValue, EvidenceRefView, NofoQuestionView } from './answerModel';

export interface QuestionSwitcherBarProps {
  questions: NofoQuestionView[];
  answers: ReadonlyMap<string, AnswerValue>;
  evidence: ReadonlyMap<string, EvidenceRefView[]>;
  selectedId: string | null;
  showAll: boolean;
  onSelect: (questionId: string) => void;
  onToggleShowAll: () => void;
}

export const QuestionSwitcherBar: React.FC<QuestionSwitcherBarProps> = ({
  questions,
  answers,
  evidence,
  selectedId,
  showAll,
  onSelect,
  onToggleShowAll,
}) => {
  if (questions.length <= 1) return null;

  return (
    <nav
      aria-label="Funder questions"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.5rem',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', flex: 1 }}>
        {questions.map((q, idx) => {
          const isSelected = !showAll && q.id === selectedId;
          const isAnswered = (answers.get(q.id)?.content ?? '').trim().length > 0;
          const isCited = (evidence.get(q.id) ?? []).length > 0;
          const dot = !isAnswered
            ? SECTION_STATUS_COLORS.not_started
            : isCited
              ? SECTION_STATUS_COLORS.done
              : SECTION_STATUS_COLORS.drafting;
          const label = q.section || q.text;

          return (
            <button
              key={q.id}
              type="button"
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelect(q.id)}
              title={q.text}
              style={{
                ...GRANT_TYPE.meta,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                height: '2rem',
                padding: '0 0.75rem',
                borderRadius: '999px',
                border: `1px solid ${isSelected ? T.ink : T.borderSubtle}`,
                background: isSelected ? T.card : T.bgSurface,
                color: isSelected ? T.ink : T.muted,
                fontWeight: isSelected ? 700 : 600,
                cursor: 'pointer',
                fontFamily: T.font,
                maxWidth: '17rem',
                boxShadow: isSelected ? T.shadowSoft : 'none',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '0.45rem',
                  height: '0.45rem',
                  borderRadius: '999px',
                  background: dot,
                  flexShrink: 0,
                }}
              />
              <span style={{ flexShrink: 0 }}>Q{idx + 1}</span>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onToggleShowAll}
        style={{
          ...GRANT_TYPE.meta,
          background: 'transparent',
          border: 'none',
          color: T.gold,
          fontWeight: 600,
          cursor: 'pointer',
          fontFamily: T.font,
          padding: '0.25rem 0.4rem',
          whiteSpace: 'nowrap',
        }}
      >
        {showAll ? 'Focus one' : `Show all (${questions.length})`}
      </button>
    </nav>
  );
};
