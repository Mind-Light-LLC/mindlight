import React from 'react';
import type { AskSuggestion } from '@lib/algorithms/askAmount';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';

interface SuggestedAskProps {
  /** From `@lib/algorithms/askAmount`; null when the history cannot justify one. */
  suggestion: AskSuggestion | null;
}

/**
 * The suggested ask, as ONE line with its evidence directly underneath.
 *
 * It lives here and nowhere else on purpose. A human reads a brief before a
 * meeting and can weigh the basis against what they know about the donor; a
 * number merged into a mass email cannot be weighed by anyone, and a wrong one
 * lands in hundreds of inboxes. So this never becomes a mailer merge field.
 *
 * When the rule declines to suggest anything, this states that plainly rather
 * than printing a $0 dressed up as a recommendation.
 */
export const SuggestedAsk = ({ suggestion }: SuggestedAskProps) => (
  <div
    style={{
      padding: '0.75rem 1rem',
      borderRadius: '12px',
      background: T.card,
      border: `1px solid ${T.borderSubtle}`,
      display: 'flex',
      flexDirection: 'column',
      gap: '0.2rem',
    }}
  >
    <span
      style={{
        fontSize: '0.6rem',
        fontWeight: 800,
        color: T.muted,
        textTransform: 'uppercase',
        letterSpacing: '1px',
      }}
    >
      Suggested ask
    </span>
    {suggestion ? (
      <>
        <span style={{ fontSize: '1.15rem', fontWeight: 800, color: T.accent }}>
          ${suggestion.amount.toLocaleString('en-US')}
          <span
            style={{
              marginLeft: '0.45rem',
              fontSize: '0.68rem',
              fontWeight: 700,
              color: T.muted,
              textTransform: 'uppercase',
              letterSpacing: '0.4px',
            }}
          >
            {suggestion.confidence} confidence
          </span>
        </span>
        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: T.muted, lineHeight: 1.5 }}>
          {suggestion.basis} Confidence comes from how much history exists, not from any read on the
          donor.
        </span>
      </>
    ) : (
      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: T.muted, lineHeight: 1.5 }}>
        No suggested ask. This donor has fewer than two gifts with a recorded date, which is not
        enough to justify a number.
      </span>
    )}
  </div>
);
