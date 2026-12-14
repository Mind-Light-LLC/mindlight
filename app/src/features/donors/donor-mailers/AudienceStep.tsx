import React from 'react';
import { Users, HeartHandshake, Waves, Sprout, Activity } from 'lucide-react';
import type { DonorSegment } from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import type { AttentionBuckets } from '../donor-attention/attentionSignals';
import { resolveRecipients, type MailerDonor } from './mailerModel';
import {
  BUCKET_LABELS,
  donorsForAudience,
  type BucketKey,
  type MailerAudience,
} from './useMailerData';

interface AudienceStepProps {
  donors: MailerDonor[];
  segments: DonorSegment[];
  buckets: AttentionBuckets;
  /**
   * The org's fiscal year start month, threaded into segment-audience matching
   * so a saved LYBUNT/SYBUNT segment's reach is computed against the same year
   * the builder uses, not a silent calendar-year default. Defaults to 1
   * (calendar year) via the hook that resolves it.
   */
  fiscalYearStartMonth: number;
  selected: MailerAudience | null;
  onSelect: (audience: MailerAudience) => void;
}

const BUCKET_ICONS: Record<BucketKey, typeof HeartHandshake> = {
  thankYous: HeartHandshake,
  lapsing: Waves,
  newDonors: Sprout,
};

function sameAudience(a: MailerAudience | null, b: MailerAudience): boolean {
  if (!a) return false;
  if (a.type !== b.type) return false;
  if (a.type === 'segment' && b.type === 'segment') return a.segment.id === b.segment.id;
  if (a.type === 'bucket' && b.type === 'bucket') return a.bucket === b.bucket;
  return a.type === 'all';
}

function AudienceOption({
  icon: Icon,
  label,
  reachable,
  unreachable,
  active,
  onClick,
}: {
  icon: typeof Users;
  label: string;
  reachable: number;
  unreachable: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        padding: '0.65rem 0.9rem',
        borderRadius: '11px',
        textAlign: 'left',
        cursor: 'pointer',
        background: active ? T.accentSoft : T.card,
        border: `1px solid ${active ? 'rgba(219, 39, 119, 0.35)' : T.borderSubtle}`,
      }}
    >
      <Icon size={16} color={active ? T.accent : T.muted} style={{ flexShrink: 0 }} />
      <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: active ? T.accent : T.ink }}>
          {label}
        </span>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: T.muted }}>
          {reachable} with email
          {unreachable > 0 ? ` · ${unreachable} unreachable (no email)` : ''}
        </span>
      </span>
    </button>
  );
}

/**
 * Step 1: pick who the mailer goes to. Every option shows its honest reach:
 * how many matched donors have a sendable email, and how many do not.
 */
export function AudienceStep({
  donors,
  segments,
  buckets,
  fiscalYearStartMonth,
  selected,
  onSelect,
}: AudienceStepProps) {
  const options: { audience: MailerAudience; icon: typeof Users; label: string }[] = [
    { audience: { type: 'all' }, icon: Users, label: 'All donors' },
    ...(Object.keys(BUCKET_LABELS) as BucketKey[]).map((bucket) => ({
      audience: { type: 'bucket', bucket } as MailerAudience,
      icon: BUCKET_ICONS[bucket],
      label: BUCKET_LABELS[bucket],
    })),
    ...segments.map((segment) => ({
      audience: { type: 'segment', segment } as MailerAudience,
      icon: Activity,
      label: `Segment: ${segment.name}`,
    })),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {options.map((option) => {
        const matched = donorsForAudience(option.audience, donors, buckets, {
          fiscalYearStartMonth,
        });
        const { eligible, excluded } = resolveRecipients(matched);
        return (
          <AudienceOption
            key={option.label}
            icon={option.icon}
            label={option.label}
            reachable={eligible.length}
            unreachable={excluded.length}
            active={sameAudience(selected, option.audience)}
            onClick={() => onSelect(option.audience)}
          />
        );
      })}
      {segments.length === 0 && (
        <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600, color: T.faint }}>
          Segments you save in People &gt; Segments appear here as audiences.
        </p>
      )}
    </div>
  );
}
