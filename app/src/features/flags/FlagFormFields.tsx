import React from 'react';
import type { FlagSeverity } from '@api';
import type { FlagEvidence } from './evidence';
import {
  FLAG_TOKENS as T,
  SEVERITY_OPTIONS,
  helperStyle,
  labelStyle,
  pillStyle,
  wellStyle,
} from './flagModel';

const ARROW_DELTA: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * The severity picker: four words in the reporter's voice as a radio group
 * with a roving tabindex; arrow keys move and select. Buttons rather than
 * inputs so the pills paint from the tokens.
 */
export function FlagSeverityPicker({
  value,
  onChange,
}: {
  value: FlagSeverity | null;
  onChange: (value: FlagSeverity) => void;
}): JSX.Element {
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = SEVERITY_OPTIONS.findIndex((o) => o.value === value);

  const onKeyDown = (index: number) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const delta = ARROW_DELTA[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + SEVERITY_OPTIONS.length) % SEVERITY_OPTIONS.length;
    onChange(SEVERITY_OPTIONS[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div>
      <span id="flag-severity-label" style={labelStyle}>
        Is this stopping your work?
      </span>
      <div
        role="radiogroup"
        aria-labelledby="flag-severity-label"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}
      >
        {SEVERITY_OPTIONS.map((opt, i) => {
          const selected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (selectedIndex === -1 && i === 0) ? 0 : -1}
              ref={(el) => {
                refs.current[i] = el;
              }}
              onClick={() => onChange(opt.value)}
              onKeyDown={onKeyDown(i)}
              style={{
                ...pillStyle,
                ...(selected
                  ? {}
                  : { color: T.ink, background: 'transparent', borderColor: T.borderStrong }),
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** What we attach, shown before send. Read-only by construction: no controls. */
export function FlagEvidenceBlock({ evidence }: { evidence: FlagEvidence }): JSX.Element {
  const calls = evidence.recent_failed_calls
    .map((c) => (c.status ? `${c.functionName} (${c.status})` : c.functionName))
    .join(', ');
  const rows: Array<[string, string]> = [
    ['Page', evidence.route || '/'],
    ['Release', evidence.release],
    ['Reference', evidence.correlation_id ?? evidence.sentry_event_id ?? 'None yet'],
    ['Last failed calls', calls || 'None'],
  ];
  return (
    <section aria-labelledby="flag-evidence-title" data-testid="flag-evidence" style={wellStyle}>
      <span id="flag-evidence-title" style={{ ...labelStyle, marginBottom: 0 }}>
        Attached for you
      </span>
      <dl
        style={{
          margin: 0,
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          gap: '0.25rem 0.75rem',
          fontSize: '0.78rem',
          lineHeight: 1.45,
        }}
      >
        {rows.map(([term, detail]) => (
          <React.Fragment key={term}>
            <dt style={{ color: T.muted, fontWeight: 600 }}>{term}</dt>
            <dd style={{ margin: 0, color: T.ink, overflowWrap: 'anywhere' }}>{detail}</dd>
          </React.Fragment>
        ))}
      </dl>
      {evidence.error ? (
        <p style={{ ...helperStyle, color: T.ink, overflowWrap: 'anywhere' }}>{evidence.error}</p>
      ) : null}
      <p style={helperStyle}>We attach this so the fix lands faster. Nothing you did not type.</p>
    </section>
  );
}
