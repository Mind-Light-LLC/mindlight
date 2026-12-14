import React from 'react';

/**
 * Editable workspace holding copy — swap `WORKSPACE_QUOTE_DEFAULT` or pass props from the parent.
 * Styled as a compact glass “card” so it reads separately from the main layout.
 */
export const WORKSPACE_QUOTE_DEFAULT = {
  text: 'The world is violent and mercurial—it will have its way with you. We are saved only by love—love for each other and the love that we pour into the art we feel compelled to share: being a parent; being a writer; being a painter; being a friend. We live in a perpetually burning building, and what we must save from it, all the time, is love.',
  attribution: 'Tennessee Williams',
  /** Optional subtitle, e.g. interview / year — leave empty to hide */
  sourceNote: 'Interview, New Orleans · 1982',
} as const;

export type WorkspaceQuoteProps = {
  quote?: string;
  attribution?: string;
  sourceNote?: string;
  /** Extra room below so fixed UI (e.g. cookie banner) does not cover the text */
  reserveBottomPx?: number;
  /** Match a parent card width (e.g. 480) */
  maxWidthPx?: number;
  /** Center quote text (e.g. under a centered pending card) */
  textAlign?: 'left' | 'center';
};

const WorkspaceQuote = ({
  quote = WORKSPACE_QUOTE_DEFAULT.text,
  attribution = WORKSPACE_QUOTE_DEFAULT.attribution,
  sourceNote = WORKSPACE_QUOTE_DEFAULT.sourceNote,
  reserveBottomPx = 112,
  maxWidthPx = 640,
  textAlign = 'left',
}: WorkspaceQuoteProps) => {
  const align = textAlign;
  return (
    <aside
      aria-label="Quote"
      style={{
        width: '100%',
        maxWidth: `${maxWidthPx}px`,
        margin: '0 auto',
        marginBottom: `max(${reserveBottomPx}px, env(safe-area-inset-bottom, 0px))`,
        padding: '0 1.25rem',
        boxSizing: 'border-box',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div
        style={{
          borderRadius: '18px',
          padding: '0.85rem 1.1rem 1rem',
          background:
            'linear-gradient(155deg, rgba(255, 255, 255, 0.72) 0%, rgba(252, 247, 236, 0.58) 100%)',
          border: '1px solid rgba(212, 175, 55, 0.28)',
          backdropFilter: 'blur(16px) saturate(1.08)',
          WebkitBackdropFilter: 'blur(16px) saturate(1.08)',
          boxShadow: '0 10px 36px rgba(28, 23, 15, 0.1), 0 0 0 1px rgba(255, 255, 255, 0.55) inset',
        }}
      >
        <div
          style={{
            height: '1px',
            background: 'linear-gradient(90deg, transparent, rgba(212, 175, 55, 0.4), transparent)',
            marginBottom: '0.55rem',
          }}
        />
        <blockquote
          style={{
            margin: 0,
            fontSize: 'clamp(0.78rem, 1.85vw, 0.9rem)',
            lineHeight: 1.72,
            color: 'rgba(42, 38, 32, 0.9)',
            fontStyle: 'italic',
            fontWeight: 500,
            letterSpacing: '0.01em',
            textAlign: align,
          }}
        >
          &ldquo;{quote}&rdquo;
        </blockquote>
        <div
          style={{
            marginTop: '0.45rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.15rem',
            alignItems: align === 'center' ? 'center' : 'flex-start',
          }}
        >
          <cite
            style={{
              fontSize: '0.72rem',
              fontStyle: 'normal',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'rgba(120, 105, 75, 0.92)',
            }}
          >
            {attribution}
          </cite>
          {sourceNote ? (
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: 600,
                letterSpacing: '0.06em',
                color: 'rgba(100, 90, 72, 0.75)',
              }}
            >
              {sourceNote}
            </span>
          ) : null}
        </div>
      </div>
    </aside>
  );
};

export default WorkspaceQuote;
