/**
 * @module features/artifacts/citations/CitationTrustBar
 *
 * The one-line trust summary above an artifact editor.
 *
 * WHAT THE COPY IS DOING, because it is the whole point of the component.
 *
 * It says "traceable to your data", never "verified" or "accurate". Phil cited a
 * row; it did not audit the claim. Overstating that is the exact failure this
 * feature exists to prevent, so the wording is deliberately narrow.
 *
 * Each problem state is phrased as WHAT HAPPENED, never as an accusation.
 * Editing a cited sentence is a normal, legitimate thing for a person to do, and
 * the product's job is to say the trace no longer holds, not to imply anyone did
 * something wrong.
 *
 * `unsealed` is reported separately rather than folded into the traceable count.
 * It is the state that most wants to be quietly treated as fine, and counting it
 * as backed would be the false green the whole feature is organized against.
 *
 * A document with no citations shows nothing. An empty "0 of 0 traceable" is
 * noise on a hand-written document, and worse, it implies a standard was applied
 * where none was.
 */

import type { CitationVerdict } from '../evidence/evidenceVerdict';
import type { CitationTrustSummary } from './useCitationTrust';

export interface CitationTrustBarProps {
  summary: CitationTrustSummary;
}

/** Problem states, in the order a reader should deal with them. */
const PROBLEM_ORDER: readonly Exclude<CitationVerdict, 'traceable'>[] = [
  'evidence-changed',
  'edited',
  'unresolved',
  'unsealed',
];

/** One clause per problem state. `n` is always at least 1 where these are used. */
function clause(verdict: Exclude<CitationVerdict, 'traceable'>, n: number): string {
  switch (verdict) {
    case 'evidence-changed':
      return `${n} may be out of date`;
    case 'edited':
      return `${n} edited since ${n === 1 ? 'it was' : 'they were'} cited`;
    case 'unresolved':
      return `${n} ${n === 1 ? 'points' : 'point'} at missing records`;
    case 'unsealed':
      return `${n} not re-checked`;
    default:
      return '';
  }
}

const DOT: Readonly<Record<Exclude<CitationVerdict, 'traceable'>, string>> = {
  'evidence-changed': 'var(--ml-color-warning, #b45309)',
  edited: 'var(--ml-color-warning, #b45309)',
  unresolved: 'var(--ml-color-danger, #b42318)',
  unsealed: 'var(--ml-color-text-muted, #5f5a50)',
};

const barStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.5rem',
  padding: '0.4rem 0.7rem',
  borderRadius: 10,
  border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.14))',
  background: 'var(--ml-color-bg-muted, rgba(26,26,23,0.03))',
  fontSize: '0.72rem',
  color: 'var(--ml-color-text-muted, #5f5a50)',
};

const dotStyle = (color: string): React.CSSProperties => ({
  width: 7,
  height: 7,
  borderRadius: '50%',
  background: color,
  flexShrink: 0,
});

export function CitationTrustBar({ summary }: CitationTrustBarProps) {
  // Nothing cited: say nothing. See the header.
  if (summary.total === 0) return null;

  const { counts, total, enabled } = summary;

  return (
    <div style={barStyle} role="status">
      <span style={dotStyle('var(--ml-color-success, #0f766e)')} aria-hidden />
      <span>
        <strong style={{ color: 'var(--ml-color-text-primary, #1a1a17)' }}>
          {counts.traceable} of {total}
        </strong>{' '}
        {total === 1 ? 'statement traces' : 'statements trace'} to your data
      </span>

      {PROBLEM_ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => (
        <span key={verdict} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={dotStyle(DOT[verdict])} aria-hidden />
          <span>{clause(verdict, counts[verdict])}</span>
        </span>
      ))}

      <button
        type="button"
        onClick={summary.toggle}
        aria-pressed={enabled}
        style={{
          marginLeft: 'auto',
          background: 'transparent',
          border: 'none',
          padding: '0.15rem 0.3rem',
          cursor: 'pointer',
          font: 'inherit',
          color: 'var(--ml-color-accent-gold, #8b6c2f)',
          textDecoration: 'underline',
        }}
      >
        {enabled ? 'Hide highlighting' : 'Show highlighting'}
      </button>
    </div>
  );
}
