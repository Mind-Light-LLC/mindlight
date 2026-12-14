import React from 'react';
import { colors } from '@styles/tokens';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';

/**
 * A labelled group inside a Blueprint composer.
 *
 * WHY THIS EXISTS. The Programs composer is a flat column of ten controls, and
 * the creation guideline roughly doubles that. A flat column of twenty is a
 * scroll nobody finishes: there is no way to tell which answers belong together,
 * and no way to see at a glance what is still blank.
 *
 * So a composer is a short list of named sections. `hint` answers "why am I
 * being asked this" in a few words, and `filled` reports how many of the
 * section's fields carry a value, which is what makes an unopened section
 * legible without opening it.
 *
 * Deliberately NOT collapsible-by-default. A control a person cannot see is a
 * control they will not fill, and the sections that matter most here (identity,
 * what it is, when it runs) are the ones somebody would collapse first. The
 * grouping alone does the work; if a composer later grows past what one scroll
 * can hold, `defaultOpen` is the knob to reach for rather than a second pattern.
 *
 * Matches the event composer's `Section` (`event-creator/composer`) in look and
 * in copy, so the two creation surfaces read as one standard. That one is not
 * imported here: it is pinned to the Events token set, and this kit is
 * record-agnostic by contract.
 */
export interface ComposerSectionProps {
  label: string;
  /** One short line: why this section is being asked. */
  hint?: string;
  /** How many of this section's fields carry a value. Hidden when zero. */
  filled?: number;
  /** Tints the filled badge. Supplied by the record integration, never hardcoded. */
  accent?: string;
  children: React.ReactNode;
  /** Starts collapsed, with the label and the filled count still readable. */
  defaultOpen?: boolean;
}

export function ComposerSection({
  label,
  hint,
  filled,
  accent = colors.successDark,
  children,
  defaultOpen = true,
}: ComposerSectionProps): JSX.Element {
  const [open, setOpen] = React.useState(defaultOpen);
  const bodyId = `composer-section-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-controls={bodyId}
          style={{
            all: 'unset',
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: C.muted,
          }}
        >
          {label}
        </button>
        {hint ? <span style={{ fontSize: '0.78rem', color: C.muted }}>{hint}</span> : null}
        {typeof filled === 'number' && filled > 0 ? (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: '0.68rem',
              fontWeight: 700,
              color: accent,
              background: `${accent}22`,
              borderRadius: '999px',
              padding: '0.16rem 0.5rem',
            }}
          >
            {filled} set
          </span>
        ) : null}
      </div>
      {open ? (
        <div id={bodyId} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
