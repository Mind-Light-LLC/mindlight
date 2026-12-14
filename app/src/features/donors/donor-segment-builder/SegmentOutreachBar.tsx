import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { typography } from '@styles/tokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { formatGiftDate, formatMoney } from '../donor-reports/reportsModel';
import {
  buildCohortMailerLiveDraft,
  openLiveDraftInSidePortal,
  type SidePortalLiveDraftPayload,
} from '../donor-reports/reportSidePortalBridge';
import type { SegmentDonor } from './SegmentResultsTable';

export function buildSegmentDonorBrief(
  donor: SegmentDonor,
  label: string,
): SidePortalLiveDraftPayload {
  const name = (donor.name || '').trim() || (donor.email || '').trim() || 'Supporter';
  const totalLabel = formatMoney(donor.totalGiven);
  const lastLabel = formatGiftDate(donor.lastGift ?? null);
  const target = donor.email ? `${name} (${donor.email})` : name;
  const body = `Pre-call donor brief for ${name}\n\n• Segment: ${label}\n• Lifetime recorded giving: ${totalLabel} across ${donor.giftCount} ${donor.giftCount === 1 ? 'gift' : 'gifts'}\n• Most recent gift: ${lastLabel}\n• Contact email: ${donor.email || 'Not recorded on file'}\n\nSuggested opener: Thank ${name.split(/\s+/)[0] || 'them'} for their ${totalLabel} support before sharing what this season looks like.`;
  return {
    id: `segment-brief-${donor.id}`,
    kind: 'donor_brief',
    title: `Call brief · ${name}`,
    donorName: name,
    donorEmail: donor.email || undefined,
    donorId: donor.id,
    subject: `Pre-call brief: ${name}`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Prepare a concise pre-call donor brief for ${target} (${totalLabel} across ${donor.giftCount} gifts, last gift ${lastLabel}).`,
    citations: [
      `Lifetime giving: ${totalLabel} (${donor.giftCount} ${donor.giftCount === 1 ? 'gift' : 'gifts'})`,
      `Last recorded gift: ${lastLabel}`,
    ],
    autoStream: true,
  };
}

interface SegmentOutreachBarProps {
  donors: readonly SegmentDonor[];
  totalGiving: number;
  segmentLabel: string;
  onClosePopup?: () => void;
}

export function SegmentOutreachBar({
  donors,
  totalGiving,
  segmentLabel,
  onClosePopup,
}: SegmentOutreachBarProps) {
  const handleDraftOutreach = () => {
    const draft = buildCohortMailerLiveDraft({
      id: `segment-outreach-${donors.length}`,
      title: `Segment outreach · ${segmentLabel}`,
      audienceLabel: `${segmentLabel} (${donors.length} ${donors.length === 1 ? 'donor' : 'donors'})`,
      subject: 'An update for our supporters',
      donors: donors.map((donor) => ({
        name: donor.name || donor.email || 'Supporter',
        email: donor.email,
        donorId: donor.id,
        amount: donor.totalGiven,
      })),
      totalGiving,
      contextLine: `Together, the ${donors.length} ${donors.length === 1 ? 'supporter' : 'supporters'} in this group have contributed ${formatMoney(totalGiving)} in recorded giving.`,
      promptGoal: `Draft a warm, grounded outreach email for ${segmentLabel}.`,
    });
    openLiveDraftInSidePortal(draft, onClosePopup);
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        flexWrap: 'wrap',
        padding: '0.65rem 1rem',
        background: T.bgSurface,
        borderBottom: `1px solid ${T.borderSubtle}`,
      }}
    >
      <span style={{ fontSize: typography.sm, fontWeight: typography.semibold, color: T.muted }}>
        <strong style={{ color: T.ink, fontWeight: typography.extrabold }}>{donors.length}</strong>{' '}
        {donors.length === 1 ? 'donor matches' : 'donors match'} · {formatMoney(totalGiving)}{' '}
        recorded giving
      </span>
      <button
        type="button"
        data-testid="segment-draft-outreach-btn"
        onClick={handleDraftOutreach}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.36rem 0.85rem',
          borderRadius: '999px',
          border: 'none',
          background: DONORS_ACCENT,
          color: ON_ACCENT,
          fontSize: typography.xs,
          fontWeight: typography.extrabold,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        Draft Outreach in Side Workspace <ArrowUpRight size={13} />
      </button>
    </div>
  );
}
