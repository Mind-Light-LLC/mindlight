import React, { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { LayoutDashboard } from 'lucide-react';
import { formatCurrency } from './quiet-phase-dashboard/helpers';
import { QuietPhaseInfoModal } from './quiet-phase-dashboard/QuietPhaseInfoModal';
import {
  leadGiftPercentOfGoal,
  leadGiftSubvalue,
  readLeadGift,
} from './quiet-phase-dashboard/leadGift';
import { readProspects } from './quiet-phase-dashboard/prospects';
import { neutralGlass } from '@styles/accentGlass';

/**
 * Quiet Phase Dashboard - Refined for "Single Window" View
 * Track progress towards the 75% goal before going public.
 *
 * `pledges` are real `public.pledges` rows for this org, read by the caller
 * through the Commitments spine. They used to be two invented donors seeded in
 * a component's own state, which is what made the Lead Gift tile and the
 * "Secure Lead Gift (>20% of goal)" checklist item unrelated to the money the
 * org had actually been promised. The attribution rule is in `leadGift.ts`, and
 * `pledgesLoading` exists so the tile can hold rather than announce "none"
 * while the read is still in flight.
 *
 * `prospects` defaults to `null`, not `[]`, and the difference is the whole
 * point: no surface in the product records a major-gift prospect any more, so
 * the caller has nothing to pass, and the tile says "Not tracked yet" instead of
 * printing a confident `0` identified and `0 Solicited` to every org running a
 * capital campaign. The rule is in `prospects.ts`.
 */

type CampaignItem = Record<string, unknown> & {
  id?: string | number;
  name?: string;
  goal?: number;
  raised?: number;
  quietGoal?: number;
  quietRaised?: number;
  boardParticipation?: number;
  public_giving_enabled?: boolean | null;
  document_content?: { word_count?: number | null; html?: string | null } | null;
};

function recordedAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function caseWords(campaign: CampaignItem): number | null {
  const doc = campaign.document_content;
  if (!doc || typeof doc !== 'object') return null;
  return recordedAmount(doc.word_count);
}

// ── Main Dashboard ──
const QuietPhaseDashboard = ({
  campaign,
  campaigns = [],
  prospects = null,
  pledges = [],
  pledgesLoading = false,
  onRecordPledge,
  onOpenTab,
}: {
  campaign?: CampaignItem;
  campaigns?: CampaignItem[];
  prospects?: Parameters<typeof readProspects>[0];
  pledges?: Parameters<typeof readLeadGift>[0];
  pledgesLoading?: boolean;
  onRecordPledge?: () => void;
  onOpenTab?: (tab: 'overview' | 'case-builder' | 'quiet-phase' | 'timeline') => void;
}) => {
  const [selectedCampaignId] = useState(campaign?.id || '');
  const [showInfo, setShowInfo] = useState(false);

  const activeCampaign = useMemo(() => {
    return campaigns.find((c) => c.id === selectedCampaignId) || campaign;
  }, [selectedCampaignId, campaigns, campaign]);

  const metrics = useMemo(() => {
    if (!activeCampaign) return null;

    const raised = activeCampaign.raised || 0;
    const goal = activeCampaign.goal || 1;
    const progress = raised / goal;

    const leadGift = readLeadGift(pledges, activeCampaign.name);
    const leadGiftPercent = leadGiftPercentOfGoal(leadGift, activeCampaign.goal);

    const boardMeasured = Number.isFinite(Number(activeCampaign.boardParticipation));
    const boardParticipation = boardMeasured ? Number(activeCampaign.boardParticipation) : 0;

    return {
      raised,
      goal,
      progress,
      leadGift,
      leadGiftPercent,
      boardMeasured,
      boardParticipation,
      prospectReading: readProspects(prospects),
      isReady: progress >= 0.75,
    };
  }, [activeCampaign, prospects, pledges]);

  if (!activeCampaign) {
    return (
      <div
        style={{
          ...neutralGlass(),
          border: '1.5px dashed rgba(0,0,0,0.1)',
          borderRadius: '24px',
          padding: '4rem 2rem',
          textAlign: 'center',
        }}
      >
        <LayoutDashboard
          size={48}
          color="#2563EB"
          style={{ marginBottom: '1.5rem', opacity: 0.5 }}
        />
        <h3
          style={{
            fontSize: '1.25rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            marginBottom: '0.5rem',
          }}
        >
          Select a Campaign
        </h3>
        <p style={{ color: '#888', maxWidth: '400px', margin: '0 auto' }}>
          Choose a campaign to monitor your quiet phase progress and milestones.
        </p>
      </div>
    );
  }

  if (!metrics) return null;
  const { leadGift, leadGiftPercent, boardMeasured, boardParticipation } = metrics;

  // Nothing is measured until the pledge read settles, so the tile holds instead
  // of reporting "no pledges recorded" over a list it has not seen yet.
  const leadGiftValue = pledgesLoading
    ? '-'
    : leadGift.measured
      ? formatCurrency(leadGift.amount)
      : 'None yet';
  const leadGiftNote = pledgesLoading
    ? 'Reading pledges'
    : leadGiftSubvalue(leadGift, leadGiftPercent);

  const quietGoal = recordedAmount(activeCampaign.quietGoal);
  const quietRaised = recordedAmount(activeCampaign.quietRaised);
  const campaignGoal = recordedAmount(activeCampaign.goal);
  const campaignRaised = recordedAmount(activeCampaign.raised);
  const hasQuietTotals = quietGoal !== null || quietRaised !== null;
  const shownRaised = hasQuietTotals ? quietRaised : campaignRaised;
  const shownGoal = hasQuietTotals ? quietGoal : campaignGoal;
  const shownPercent =
    shownGoal !== null && shownGoal > 0 && shownRaised !== null
      ? Math.min(100, Math.round((shownRaised / shownGoal) * 100))
      : null;
  const raisedLabel =
    shownRaised === null ? 'Raised not recorded' : `$${shownRaised.toLocaleString('en-US')}`;
  const goalLabel = shownGoal === null ? 'goal not set' : `$${shownGoal.toLocaleString('en-US')}`;
  const words = caseWords(activeCampaign);
  const caseHtml = activeCampaign.document_content?.html;
  const hasCase =
    (words !== null && words > 0) || (typeof caseHtml === 'string' && caseHtml.trim() !== '');
  const giving = activeCampaign.public_giving_enabled;

  const rows: Array<[string, React.ReactNode, React.ReactNode, string, (() => void)?]> = [
    [
      'Lead gifts',
      leadGiftValue,
      leadGiftNote,
      pledgesLoading ? 'Reading' : leadGift.measured ? 'Recorded' : 'Not recorded',
      onRecordPledge,
    ],
    [
      'Board giving',
      boardMeasured ? (
        <>
          <span>{Math.round(boardParticipation * 100)}%</span> <span>Participation</span>
        </>
      ) : (
        'Board giving is not recorded on this campaign.'
      ),
      boardMeasured
        ? 'Taken from the participation figure saved on this campaign.'
        : 'No board gift count is saved.',
      boardMeasured ? 'Recorded' : 'Not recorded',
    ],
    [
      'Case for support',
      hasCase
        ? `A case is saved${words !== null && words > 0 ? ` (${words} words)` : ''}.`
        : 'No case for support is saved yet.',
      'No approval is saved for this case.',
      'Not approved',
      onOpenTab ? () => onOpenTab('case-builder') : undefined,
    ],
    [
      'Giving page',
      giving === true
        ? 'The public giving page is on.'
        : giving === false
          ? 'The public giving page is off.'
          : 'Public giving is not on this campaign record.',
      'This screen does not publish a page or send a receipt.',
      giving === true ? 'On' : 'Off',
    ],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={S.card}>
        <div style={S.topRow}>
          <span style={S.eyebrow}>QUIET PHASE · WHAT MUST BE TRUE BEFORE IT GOES PUBLIC</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={S.bigNum}>
              {raisedLabel} of {goalLabel}
            </span>
            <span style={S.eyebrow}>
              {hasQuietTotals
                ? 'quiet-phase totals saved on this campaign'
                : 'No separate quiet-phase total is saved. This is the campaign record.'}
              {shownPercent !== null ? ` · ${shownPercent} percent of the goal` : ''}
            </span>
          </div>
        </div>
        {shownPercent !== null ? (
          <div style={S.barTrack}>
            <div
              style={{
                width: `${shownPercent}%`,
                height: '100%',
                background: 'var(--ws-accent)',
              }}
            />
          </div>
        ) : null}
        {rows.map(([label, title, sub, badge, action]) => (
          <div key={label} style={S.row}>
            <span style={S.eyebrow}>{label}</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ml-color-text-primary)' }}>
                {title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ml-color-text-muted)', lineHeight: 1.45 }}>
                {sub}
              </div>
            </div>
            {action ? (
              <button type="button" onClick={action} style={S.badge}>
                {badge}
              </button>
            ) : (
              <span style={S.badge}>{badge}</span>
            )}
          </div>
        ))}
      </div>

      <div style={S.footerCard}>
        <div>
          <div style={S.eyebrow}>GOING PUBLIC</div>
          <div style={{ fontSize: 13, color: 'var(--ml-color-text-muted)', lineHeight: 1.5 }}>
            Opening the campaign to the full list is a separate step. This page does not email
            donors or mark the case approved.
          </div>
        </div>
        <button type="button" onClick={() => setShowInfo(true)} style={S.holdBtn}>
          Hold in quiet phase
        </button>
      </div>

      {/* ── Info Modal ── */}
      <AnimatePresence>
        {showInfo && <QuietPhaseInfoModal onClose={() => setShowInfo(false)} />}
      </AnimatePresence>
    </div>
  );
};

const mono = '"JetBrains Mono", monospace';
const serif = '"Fraunces", Georgia, serif';
const bdr = '1px solid var(--ml-color-border-subtle)';
const S: Record<string, React.CSSProperties> = {
  card: {
    background: 'var(--ml-color-surface-card)',
    border: bdr,
    borderRadius: 12,
    padding: 24,
  },
  topRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 12,
  },
  eyebrow: { fontFamily: mono, fontSize: 11, color: 'var(--ml-color-text-muted)' },
  bigNum: { fontFamily: serif, fontSize: 26, color: 'var(--ml-color-text-primary)' },
  barTrack: {
    width: '100%',
    height: 10,
    borderRadius: 99,
    background: 'var(--ml-color-bg-elevated)',
    overflow: 'hidden',
    display: 'flex',
    marginTop: 12,
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '180px 1fr 120px',
    gap: 14,
    padding: '14px 0',
    borderBottom: bdr,
    alignItems: 'center',
  },
  badge: {
    justifySelf: 'end',
    padding: '3px 9px',
    borderRadius: 99,
    border: 0,
    fontFamily: mono,
    fontSize: 10,
  },
  footerCard: {
    background: 'var(--ml-color-surface-card)',
    border: bdr,
    borderRadius: 10,
    padding: '16px 20px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  holdBtn: {
    padding: '8px 14px',
    borderRadius: 8,
    background: 'var(--ml-color-bg-elevated)',
    border: bdr,
    fontSize: 12,
    color: 'var(--ml-color-text-muted)',
    cursor: 'pointer',
  },
};

export default QuietPhaseDashboard;
