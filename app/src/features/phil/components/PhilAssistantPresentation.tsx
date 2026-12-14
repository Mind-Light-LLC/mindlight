import { neutralGlass } from '@styles/accentGlass';
import type { PhilMessage } from '../types';

export interface PhilAssistantPresentationProps {
  message: PhilMessage;
}

/**
 * Optional structured “what Phil produced” chrome when `message.presentation` is set
 * (typically from tactical envelope metadata — Phase G).
 */
export function PhilAssistantPresentation({ message }: PhilAssistantPresentationProps) {
  const p = message.presentation;
  if (!p) return null;
  const deliverables = Array.isArray(p.deliverables)
    ? p.deliverables.filter((x) => typeof x === 'string' && x.trim().length > 0)
    : [];
  const actionHints = Array.isArray(p.actionHints)
    ? p.actionHints.filter((x) => typeof x === 'string' && x.trim().length > 0)
    : [];
  if (!deliverables.length && !actionHints.length) return null;

  return (
    <div
      role="region"
      aria-label="Phil turn summary"
      style={{
        marginBottom: '0.65rem',
        padding: '0.65rem 0.75rem',
        borderRadius: '12px',
        background: 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.09))',
        border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.06))',
      }}
    >
      {deliverables.length > 0 ? (
        <div style={{ marginBottom: actionHints.length ? '0.45rem' : 0 }}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              color: 'var(--ml-color-text-muted, #64748b)',
              marginBottom: '0.25rem',
            }}
          >
            Deliverables
          </div>
          <ul
            style={{
              margin: 0,
              paddingLeft: '1.1rem',
              fontSize: '0.78rem',
              color: 'var(--ml-color-text-muted, #1e293b)',
            }}
          >
            {deliverables.map((line, idx) => (
              <li key={`${idx}-${line.slice(0, 48)}`} style={{ marginBottom: '0.15rem' }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {actionHints.length > 0 ? (
        <div>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              color: 'var(--ml-color-text-muted, #64748b)',
              marginBottom: '0.25rem',
            }}
          >
            Suggested next steps
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {actionHints.map((hint, idx) => (
              <span
                key={`${idx}-${hint.slice(0, 48)}`}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.45rem',
                  borderRadius: '8px',
                  background: String(neutralGlass().background),
                  border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.08))',
                  color: 'var(--ml-color-text-primary, #334155)',
                }}
              >
                {hint}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
