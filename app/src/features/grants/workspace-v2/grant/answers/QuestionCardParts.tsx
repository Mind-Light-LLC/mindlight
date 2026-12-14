import React from 'react';
import {
  GRANT_TYPE,
  GRANT_WORKSPACE_TOKENS as T,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
  URGENT,
} from '../../grantWorkspaceTokens';
import type { EvidenceRefView, NofoQuestionView } from './answerModel';

type ChipTone = 'section' | 'required' | 'plain';

const CHIP_TONE: Record<ChipTone, { bg: string; fg: string }> = {
  section: { bg: T.goldSoft, fg: T.gold },
  required: { bg: SECTION_STATUS_SOFT.drafting ?? T.bgSurface, fg: SECTION_STATUS_COLORS.drafting },
  plain: { bg: T.bgSurface, fg: T.muted },
};

export function RequirementChips({
  question,
}: {
  question: NofoQuestionView;
}): React.ReactElement | null {
  const chips: Array<{ label: string; tone: ChipTone }> = [];
  if (question.section) chips.push({ label: question.section, tone: 'section' });
  if (question.critical) chips.push({ label: 'Required', tone: 'required' });
  if (question.wordLimit) chips.push({ label: `${question.wordLimit} word limit`, tone: 'plain' });
  if (question.requirements) chips.push({ label: question.requirements, tone: 'plain' });
  if (chips.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
      {chips.map((chip, i) => (
        <span
          key={`${chip.label}-${i}`}
          style={{
            ...GRANT_TYPE.meta,
            background: CHIP_TONE[chip.tone].bg,
            color: CHIP_TONE[chip.tone].fg,
            borderRadius: '999px',
            padding: '0.14rem 0.6rem',
            fontWeight: 600,
          }}
        >
          {chip.label}
        </span>
      ))}
    </div>
  );
}

export function WordBudgetMeter({
  words,
  wordLimit,
}: {
  words: number;
  wordLimit?: number | null;
}): React.ReactElement {
  const overLimit = typeof wordLimit === 'number' && words > wordLimit;
  const pct =
    typeof wordLimit === 'number' && wordLimit > 0
      ? Math.min(100, Math.round((words / wordLimit) * 100))
      : null;

  return (
    <div
      style={{
        ...GRANT_TYPE.meta,
        ...GRANT_TYPE.numeric,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.45rem',
        color: overLimit ? URGENT : T.muted,
        fontWeight: 600,
        marginLeft: 'auto',
      }}
    >
      <span>{wordLimit ? `${words} / ${wordLimit} words` : `${words} words`}</span>
      {pct !== null && (
        <span
          aria-hidden="true"
          style={{
            width: '3.8rem',
            height: '0.32rem',
            borderRadius: '999px',
            background: T.bgSurface,
            overflow: 'hidden',
            display: 'inline-block',
          }}
        >
          <span
            style={{
              display: 'block',
              height: '100%',
              width: `${pct}%`,
              background: overLimit ? URGENT : SECTION_STATUS_COLORS.done,
            }}
          />
        </span>
      )}
    </div>
  );
}

export function QuestionCitationsStrip({
  citations,
}: {
  citations: EvidenceRefView[];
}): React.ReactElement | null {
  if (citations.length === 0) return null;
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.4rem',
        paddingTop: '0.45rem',
        borderTop: `1px solid ${T.borderSubtle}`,
      }}
    >
      <span style={{ ...GRANT_TYPE.meta, color: T.muted, fontWeight: 600 }}>
        Records behind this answer:
      </span>
      <ul
        aria-label="Citations"
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.35rem',
        }}
      >
        {citations.map((c, i) => (
          <li
            key={`${c.refId}-${i}`}
            style={{
              ...GRANT_TYPE.meta,
              background: SUCCESS_SOFT,
              border: `1px solid ${SUCCESS_BORDER}`,
              color: SECTION_STATUS_COLORS.done,
              borderRadius: '0.5rem',
              padding: '0.18rem 0.55rem',
              fontSize: '0.74rem',
              fontWeight: 600,
            }}
          >
            <span>{c.kind.charAt(0).toUpperCase() + c.kind.slice(1)}: </span>
            {c.snippet || c.refId}
          </li>
        ))}
      </ul>
    </div>
  );
}
