import React, { useCallback, useEffect, useRef } from 'react';
import { GRANT_WORKSPACE_TOKENS as T, GRANTS_ACCENT } from '../workspace-v2/grantWorkspaceTokens';
import { DISMISSAL_REASONS, type DismissalReason } from './discoveryFeedbackModel';

/**
 * NotRelevantMenu — asks WHY, because one button would be worse than none.
 *
 * "Not relevant" carries four unrelated signals: an eligibility error, a fit
 * judgement, a scheduling preference, and a dedupe miss. Only the first says the
 * screen was wrong, and only the first is allowed to travel beyond this org. A
 * single thumbs-down would blend all four into one number and train the screen on
 * the average of four different things.
 *
 * Each option states its own consequence, so choosing is informed rather than a
 * guess about what the product will do with the answer.
 *
 * Presentational: it raises the chosen reason and owns no persistence.
 */

export interface NotRelevantMenuProps {
  /** What is being dismissed, named in the heading so the choice has context. */
  title: string;
  onChoose: (reason: DismissalReason) => void;
  onCancel: () => void;
  /** Set while a write is in flight, to disable the options. */
  busy?: boolean;
}

const NotRelevantMenu: React.FC<NotRelevantMenuProps> = ({
  title,
  onChoose,
  onCancel,
  busy = false,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  // Escape closes. A dismissal menu that traps the user is worse than the card
  // it is attached to.
  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    },
    [onCancel],
  );

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown]);

  useEffect(() => {
    // Move focus into the menu so a keyboard user is not stranded behind it.
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, []);

  return (
    <div
      ref={ref}
      data-testid="not-relevant-menu"
      role="group"
      aria-label={`Why is ${title} not relevant?`}
      style={{
        display: 'grid',
        gap: '0.35rem',
        padding: '0.7rem',
        borderRadius: '0.6rem',
        background: T.card,
        border: `1px solid ${GRANTS_ACCENT}44`,
        fontFamily: T.font,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: '0.68rem',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          fontWeight: 700,
          color: T.muted,
        }}
      >
        Not relevant, because
      </p>

      {DISMISSAL_REASONS.map((spec) => (
        <button
          key={spec.reason}
          type="button"
          data-testid={`dismiss-reason-${spec.reason}`}
          disabled={busy}
          onClick={() => onChoose(spec.reason)}
          style={{
            display: 'grid',
            gap: '0.1rem',
            textAlign: 'left',
            padding: '0.5rem 0.6rem',
            borderRadius: '0.45rem',
            border: `1px solid ${spec.scope === 'global' ? `${GRANTS_ACCENT}55` : T.borderSubtle}`,
            background: spec.scope === 'global' ? T.goldSoft : 'transparent',
            cursor: busy ? 'default' : 'pointer',
            opacity: busy ? 0.6 : 1,
            fontFamily: T.font,
          }}
        >
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: T.ink }}>{spec.label}</span>
          <span style={{ fontSize: '0.71rem', color: T.muted, lineHeight: 1.45 }}>
            {spec.consequence}
          </span>
        </button>
      ))}

      <button
        type="button"
        data-testid="dismiss-cancel"
        onClick={onCancel}
        style={{
          justifySelf: 'start',
          marginTop: '0.15rem',
          padding: '0.3rem 0.15rem',
          border: 'none',
          background: 'transparent',
          color: T.muted,
          fontSize: '0.73rem',
          fontWeight: 600,
          fontFamily: T.font,
          cursor: 'pointer',
        }}
      >
        Keep it
      </button>
    </div>
  );
};

export default NotRelevantMenu;
