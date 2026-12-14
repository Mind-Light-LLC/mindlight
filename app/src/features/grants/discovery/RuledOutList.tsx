import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  URGENT,
  URGENT_SOFT,
} from '../workspace-v2/grantWorkspaceTokens';
import { EXCLUSION_LABELS, type RuledOutRow } from './ruledOutModel';

/**
 * RuledOutList — what the eligibility screen excluded, and why.
 *
 * Deliberately NOT collapsed by default and NOT hidden behind a filter. The list
 * is the only visible proof that a screen ran; without it, three surviving cards
 * are indistinguishable from a search that happened to find three things. It is
 * also the only channel through which a false negative can ever reach us, since
 * an org never learns about a grant that was wrongly excluded and therefore never
 * complains about one.
 *
 * Presentational only: it owns no data access and no persistence. The correction
 * is raised to the caller, which decides what to write.
 */

export interface RuledOutListProps {
  rows: RuledOutRow[];
  /**
   * Total excluded, when more were screened than are listed. The ladder caps its
   * ruled-out set, so the count and the list legitimately differ; saying so is
   * better than silently implying the list is everything.
   */
  totalCount?: number;
  /** The org says this exclusion is wrong. The one false-negative channel. */
  onCorrect?: (row: RuledOutRow) => void;
  /** Set while a correction for this URL is in flight. */
  pendingUrl?: string | null;
  /** URLs already corrected this session, so the row can acknowledge it. */
  correctedUrls?: ReadonlySet<string>;
}

const RuledOutList: React.FC<RuledOutListProps> = ({
  rows,
  totalCount,
  onCorrect,
  pendingUrl = null,
  correctedUrls,
}) => {
  if (rows.length === 0) return null;

  const total =
    typeof totalCount === 'number' && totalCount > rows.length ? totalCount : rows.length;
  const hidden = total - rows.length;

  return (
    <section
      data-testid="ruled-out-list"
      aria-label="Opportunities ruled out for your organization"
      style={{
        padding: '0.9rem 1rem 0.95rem',
        borderRadius: '0.75rem',
        background: T.bgSurface,
        border: `1px dashed ${T.borderStrong}`,
        fontFamily: T.font,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginBottom: '0.55rem',
        }}
      >
        <ShieldCheck size={14} aria-hidden style={{ color: GRANTS_ACCENT, flexShrink: 0 }} />
        <span
          style={{
            fontSize: '0.66rem',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            fontWeight: 700,
            color: T.muted,
          }}
        >
          Ruled out for you
        </span>
        <span
          data-testid="ruled-out-count"
          style={{
            fontSize: '0.64rem',
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            padding: '0.1rem 0.38rem',
            borderRadius: '0.25rem',
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            color: T.muted,
          }}
        >
          {total}
        </span>
        <span style={{ fontSize: '0.73rem', color: T.muted }}>
          We checked these so you do not have to. Tell us if we got one wrong.
        </span>
      </div>

      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}>
        {rows.map((row) => {
          const corrected = correctedUrls?.has(row.opportunityUrl) ?? false;
          const pending = pendingUrl === row.opportunityUrl;
          return (
            <li
              key={row.opportunityUrl}
              data-testid={`ruled-out-row-${row.reason}`}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                gap: '0.2rem 0.6rem',
                padding: '0.5rem 0.6rem',
                borderRadius: '0.5rem',
                background: T.card,
                border: `1px solid ${T.borderSubtle}`,
                opacity: corrected ? 0.6 : 1,
              }}
            >
              <span
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  color: URGENT,
                  background: URGENT_SOFT,
                  padding: '0.22rem 0.4rem',
                  borderRadius: '0.3rem',
                  flexShrink: 0,
                }}
              >
                {EXCLUSION_LABELS[row.reason]}
              </span>
              <span style={{ fontSize: '0.79rem', fontWeight: 600, color: T.muted }}>
                {row.title}
              </span>
              {row.sentence ? (
                <span style={{ fontSize: '0.73rem', color: T.muted, width: '100%' }}>
                  {row.sentence}
                </span>
              ) : null}
              {onCorrect ? (
                <button
                  type="button"
                  data-testid={`ruled-out-correct-${row.reason}`}
                  onClick={() => onCorrect(row)}
                  disabled={pending || corrected}
                  aria-label={`Tell us you are eligible for ${row.title}`}
                  style={{
                    fontFamily: T.font,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: corrected ? T.muted : GRANTS_ACCENT,
                    padding: '0.16rem 0.42rem',
                    borderRadius: '0.3rem',
                    // The `44` alpha suffix is only valid on the hex accent. Appending
                    // it to the token (which resolves to an rgba() string) produces
                    // invalid CSS and silently drops the border.
                    border: `1px solid ${corrected ? T.borderSubtle : `${GRANTS_ACCENT}44`}`,
                    background: 'transparent',
                    cursor: pending || corrected ? 'default' : 'pointer',
                  }}
                >
                  {corrected ? 'Thanks, we will re-check' : pending ? 'Sending' : 'We are eligible'}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {hidden > 0 ? (
        <p
          data-testid="ruled-out-hidden"
          style={{ margin: '0.5rem 0 0', fontSize: '0.72rem', color: T.muted }}
        >
          {hidden} more were ruled out and are not listed here.
        </p>
      ) : null}
    </section>
  );
};

export default RuledOutList;
