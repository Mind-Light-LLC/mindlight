import React from 'react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANT_TYPE,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
} from '../../grantWorkspaceTokens';

/**
 * Compact status pill on an answered question: backed by a record from the
 * org's own workspace, or not yet. Uses explicit `alignSelf: 'flex-start'` and
 * fixed compact height so it never stretches vertically beside multi-line
 * question headings. Never fabricates a citation or renders on empty answers.
 */

export interface AnswerSourceBadgeProps {
  /** Whether the current answer has non-whitespace content. */
  answered: boolean;
  /** Whether the answer already carries at least one saved citation. */
  cited: boolean;
  /** Optional count of saved citations to clarify grounding depth. */
  citationCount?: number;
}

const WARN_BORDER = 'rgba(199, 138, 42, 0.28)';

const AnswerSourceBadge: React.FC<AnswerSourceBadgeProps> = ({
  answered,
  cited,
  citationCount = 0,
}) => {
  if (!answered) return null;
  const label = cited
    ? citationCount > 1
      ? `Backed by ${citationCount} records`
      : 'Backed by a record'
    : 'No record yet';
  const colors = cited
    ? { bg: SUCCESS_SOFT, fg: SECTION_STATUS_COLORS.done, border: SUCCESS_BORDER }
    : {
        bg: SECTION_STATUS_SOFT.drafting ?? T.bgSurface,
        fg: SECTION_STATUS_COLORS.drafting,
        border: WARN_BORDER,
      };
  return (
    <span
      aria-label={cited ? 'This answer is cited' : 'This answer needs a source'}
      style={{
        ...GRANT_TYPE.meta,
        display: 'inline-flex',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: '0.38rem',
        height: '1.625rem',
        lineHeight: 1,
        background: colors.bg,
        color: colors.fg,
        border: `1px solid ${colors.border}`,
        borderRadius: '999px',
        padding: '0 0.65rem',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '0.42rem',
          height: '0.42rem',
          borderRadius: '999px',
          background: colors.fg,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
};

export default AnswerSourceBadge;
