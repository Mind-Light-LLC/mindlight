import React, { useEffect, useState } from 'react';
import { Brain } from 'lucide-react';

import { philUsageApi } from '@api';
import { Modal } from '@components/ui/Modal';
import { formatTokenCount } from '../pendingMemberWorkspaceBilling/formatters';
import { METER, PENDING_AIRY } from '../pendingMemberWorkspaceBilling/palette';
import { UsageMeterBar } from '../pendingMemberWorkspaceBilling/UsageMeterBar';
import {
  aggregatePhilUsage,
  UNROUTED_SKILL_LABEL,
  type PhilUsageBreakdown,
} from './philUsageDetail';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  /** Resolved workspace org id the meter is already scoped to. */
  nonprofitId: string;
  /** Month-to-date readout from the billing summary the meter already loaded. */
  readout: { used: number; cap: number; requests: number };
};

const RECENT_TURNS_LIMIT = 100;
const RECENT_TURNS_SHOWN = 12;
/** Em-dash placeholder for fields older audit rows do not carry. */
const PLACEHOLDER = '—';

const sectionTitleStyle: React.CSSProperties = {
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.11em',
  textTransform: 'uppercase',
  color: '#64748b',
  margin: '0 0 0.5rem',
};

const mutedStyle: React.CSSProperties = { fontSize: '0.76rem', color: '#94a3b8' };

function formatTurnTimestamp(iso: string): string {
  if (!iso) return PLACEHOLDER;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;
  return date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
}

function skillLabel(skill: string | null): string {
  if (!skill || skill === UNROUTED_SKILL_LABEL) return 'unrouted';
  return skill.replace(/_/g, ' ');
}

/** Month-to-date header: the same numbers the sidebar meter shows, plus requests. */
function UsageHeader({ readout }: { readout: Props['readout'] }) {
  const palette = PENDING_AIRY.phil;
  return (
    <div
      style={{
        padding: '0.75rem 0.85rem',
        borderRadius: 14,
        background: palette.wrapBg,
        border: palette.border,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: palette.labelColor }}>
          Month to date
        </span>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: palette.summaryColor }}>
          {formatTokenCount(readout.used)} / {formatTokenCount(readout.cap)} tokens
        </span>
      </div>
      <UsageMeterBar
        used={readout.used}
        cap={readout.cap}
        color={METER.phil}
        trackBackground={palette.meterTrack}
        height={8}
      />
      <div style={{ marginTop: 8, fontSize: '0.7rem', color: palette.detailColor }}>
        {readout.requests.toLocaleString()} Phil request{readout.requests === 1 ? '' : 's'} this
        month
      </div>
    </div>
  );
}

function BreakdownLists({ breakdown }: { breakdown: PhilUsageBreakdown }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '1rem',
        marginTop: '1.1rem',
      }}
    >
      <section aria-label="Usage by skill">
        <h3 style={sectionTitleStyle}>By skill</h3>
        {breakdown.bySkill.length ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {breakdown.bySkill.map((entry) => (
              <li
                key={entry.skill}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.78rem',
                  color: '#334155',
                }}
              >
                <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                  {skillLabel(entry.skill)}
                </span>
                <span style={{ color: '#64748b', whiteSpace: 'nowrap' }}>
                  {entry.turns} turn{entry.turns === 1 ? '' : 's'} ·{' '}
                  {entry.tokens > 0 ? `${formatTokenCount(entry.tokens)} tok` : PLACEHOLDER}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div style={mutedStyle}>No Phil turns recorded yet.</div>
        )}
      </section>
      <section aria-label="Tools called">
        <h3 style={sectionTitleStyle}>Tools called</h3>
        {breakdown.byTool.length ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {breakdown.byTool.map((entry) => (
              <li
                key={entry.tool}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.78rem',
                  color: '#334155',
                }}
              >
                <span style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: '0.72rem' }}>
                  {entry.tool}
                </span>
                <span style={{ color: '#64748b' }}>×{entry.calls}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div style={mutedStyle}>No tool calls recorded yet.</div>
        )}
      </section>
    </div>
  );
}

function RecentTurns({ breakdown }: { breakdown: PhilUsageBreakdown }) {
  const shown = breakdown.turns.slice(0, RECENT_TURNS_SHOWN);
  return (
    <section aria-label="Recent turns" style={{ marginTop: '1.1rem' }}>
      <h3 style={sectionTitleStyle}>Recent turns</h3>
      {shown.length ? (
        <div style={{ border: '1px solid rgba(15,23,42,0.08)', borderRadius: 12 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
            <thead>
              <tr style={{ color: '#64748b', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem 0.65rem', fontWeight: 700 }}>When</th>
                <th style={{ padding: '0.5rem 0.65rem', fontWeight: 700 }}>Skill</th>
                <th style={{ padding: '0.5rem 0.65rem', fontWeight: 700 }}>Tokens</th>
                <th style={{ padding: '0.5rem 0.65rem', fontWeight: 700 }}>Tools</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((turn) => (
                <tr key={turn.id} style={{ borderTop: '1px solid rgba(15,23,42,0.06)' }}>
                  <td style={{ padding: '0.5rem 0.65rem', whiteSpace: 'nowrap', color: '#334155' }}>
                    {formatTurnTimestamp(turn.occurredAt)}
                  </td>
                  <td
                    style={{
                      padding: '0.5rem 0.65rem',
                      color: '#334155',
                      textTransform: 'capitalize',
                    }}
                  >
                    {turn.skill ? skillLabel(turn.skill) : PLACEHOLDER}
                  </td>
                  <td style={{ padding: '0.5rem 0.65rem', whiteSpace: 'nowrap', color: '#334155' }}>
                    {turn.tokens ? formatTokenCount(turn.tokens.total) : PLACEHOLDER}
                  </td>
                  <td style={{ padding: '0.5rem 0.65rem', color: '#64748b' }}>
                    {turn.tools.length ? turn.tools.join(', ') : PLACEHOLDER}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={mutedStyle}>No Phil turns recorded yet.</div>
      )}
      <p style={{ ...mutedStyle, margin: '0.6rem 0 0' }}>
        Per-turn token and tool detail is recorded from today forward; older turns show{' '}
        {PLACEHOLDER}.
      </p>
    </section>
  );
}

/**
 * In-depth Phil usage modal opened from the sidebar {@link PhilUsageMeter}.
 * Month-to-date tokens/requests come from the billing summary the meter already
 * fetched; the by-skill / tools / recent-turns breakdowns are computed from the
 * workspace's recent `phil.v3.turn` audit rows via `philUsageApi` (RLS-scoped).
 */
export default function PhilUsageDetailModal({ isOpen, onClose, nonprofitId, readout }: Props) {
  const [breakdown, setBreakdown] = useState<PhilUsageBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !nonprofitId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      const { data, error: fetchError } = await philUsageApi.listRecentPhilTurns({
        nonprofitId,
        limit: RECENT_TURNS_LIMIT,
      });
      if (cancelled) return;
      if (fetchError || !data) {
        setBreakdown(null);
        setError('Could not load recent Phil activity.');
      } else {
        setBreakdown(aggregatePhilUsage(data));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, nonprofitId]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" aria-label="Phil usage details">
      <Modal.Header
        title="Phil usage"
        subtitle="Month-to-date workspace AI usage, with per-turn detail from the audit trail."
        icon={Brain}
        onClose={onClose}
      />
      <Modal.Body padding="md">
        <UsageHeader readout={readout} />
        {loading && (
          <div style={{ ...mutedStyle, marginTop: '1rem' }}>Loading recent Phil activity…</div>
        )}
        {error && !loading && (
          <div style={{ marginTop: '1rem', fontSize: '0.78rem', color: '#b91c1c' }}>{error}</div>
        )}
        {breakdown && !loading && (
          <>
            <BreakdownLists breakdown={breakdown} />
            <RecentTurns breakdown={breakdown} />
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}
