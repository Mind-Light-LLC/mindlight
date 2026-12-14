import { useState, type CSSProperties } from 'react';
import { MapPin, Calendar, Globe2, ChevronDown, ChevronRight, Link2, Check } from 'lucide-react';
import {
  formatOpportunityDate,
  formatOpportunityShiftWindow,
  formatOpportunityWhere,
} from '@features/volunteer-public';
import { FONT, CATEGORY_META } from './constants';
import { StatusBadge } from './StatusBadge';
import { SignupList } from './SignupList';

export interface OpportunityCardData {
  [key: string]: unknown;
  id?: string;
  category?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  recurrence?: string | null;
  recurrence_details?: Record<string, unknown> | null;
  volunteers_needed?: number | null;
  volunteers_filled?: number | null;
  status?: string | null;
  title?: string;
  description?: string | null;
  requirements?: string | null;
  location?: string | null;
  address?: string | null;
  is_virtual?: boolean | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

export interface OpportunityCardProps {
  opportunity: OpportunityCardData;
  nonprofitId?: string;
  isUpdating?: boolean;
  onToggleStatus?: (opportunity: OpportunityCardData) => void | Promise<void>;
  _onDelete?: () => void;
}

const CAPACITY_TRACK = 'color-mix(in srgb, var(--ml-color-text-primary) 12%, transparent)';
const BADGE_TINT = 'color-mix(in srgb, var(--ml-accent-volunteers) 10%, transparent)';
const ACTION_BTN: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.38rem 0.7rem',
  borderRadius: '8px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-surface-card)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.74rem',
  fontWeight: 700,
  fontFamily: FONT,
  cursor: 'pointer',
};

const CANONICAL_CATEGORY_ALIASES: Readonly<
  Record<string, { emoji: string; color: string; label: string }>
> = {
  food_distribution: { ...CATEGORY_META.food_bank, label: 'Food Distribution' },
  tutoring_mentoring: { ...CATEGORY_META.tutoring, label: 'Tutoring & Mentoring' },
  environmental: { ...CATEGORY_META.cleanup, label: 'Environmental' },
  elderly_care: { emoji: '💛', color: 'var(--ml-color-warning)', label: 'Elderly Care' },
  animal_welfare: { ...CATEGORY_META.animals, label: 'Animal Welfare' },
  pro_bono_professional: { ...CATEGORY_META.advocacy, label: 'Pro Bono' },
  event_support: { ...CATEGORY_META.events, label: 'Event Support' },
  community_outreach: { ...CATEGORY_META.outreach, label: 'Community Outreach' },
  administrative: { ...CATEGORY_META.admin, label: 'Administrative' },
};

function resolveCategoryMeta(category?: string | null): {
  emoji: string;
  color: string;
  label: string;
} {
  const key = category ?? '';
  const direct = (CATEGORY_META as Record<string, { emoji: string; color: string; label: string }>)[
    key
  ];
  return direct || CANONICAL_CATEGORY_ALIASES[key] || CATEGORY_META.general;
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export const OpportunityCard = ({
  opportunity,
  nonprofitId,
  isUpdating = false,
  onToggleStatus,
}: OpportunityCardProps) => {
  const [showSignups, setShowSignups] = useState(false);
  const [copied, setCopied] = useState(false);
  const cat = resolveCategoryMeta(opportunity.category);
  const formattedDate = formatOpportunityDate(opportunity.start_date ?? null);
  const shiftWindow = formatOpportunityShiftWindow(asRecordOrNull(opportunity.recurrence_details));
  const whenSummary =
    formattedDate && shiftWindow
      ? `${formattedDate} · ${shiftWindow}`
      : formattedDate || shiftWindow || 'No date set';
  const whereSummary = formatOpportunityWhere(opportunity);
  const needed = opportunity.volunteers_needed ?? 0;
  const filled = opportunity.volunteers_filled ?? 0;
  const fillPct = needed > 0 ? Math.min((filled / needed) * 100, 100) : 0;
  const isFull = needed > 0 && filled >= needed;
  const isActive = opportunity.status === 'active';

  const handleCopySignupLink = async () => {
    if (!nonprofitId || !opportunity.id) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://mindlight.studio';
    const url = `${origin}/volunteer/${nonprofitId}?opportunity=${opportunity.id}`;
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      style={{
        background: 'var(--ml-glass-surface-bg)',
        color: 'var(--ml-color-text-primary)',
        borderRadius: '16px',
        border: '1px solid var(--ml-color-border-subtle)',
        padding: '1.25rem',
        fontFamily: FONT,
        transition: 'all 0.25s ease',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.75rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: BADGE_TINT,
            padding: '0.25rem 0.6rem',
            borderRadius: '8px',
          }}
        >
          <span style={{ fontSize: '0.85rem' }}>{cat.emoji}</span>
          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: cat.color }}>
            {cat.label}
          </span>
        </div>
        <StatusBadge status={opportunity.status} />
      </div>

      <h4
        style={{
          margin: 0,
          fontSize: '1rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-primary)',
          fontFamily: FONT,
          marginBottom: '0.5rem',
          lineHeight: '1.3',
        }}
      >
        {opportunity.title}
      </h4>

      {opportunity.description && (
        <p
          style={{
            margin: 0,
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted)',
            lineHeight: '1.5',
            marginBottom: '0.75rem',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {opportunity.description}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          marginBottom: '0.75rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          <Calendar size={12} color="var(--ml-accent-volunteers)" />
          <span style={{ fontWeight: 600 }}>{whenSummary}</span>
        </div>
        {whereSummary && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.78rem',
              color: 'var(--ml-color-text-muted)',
            }}
          >
            {opportunity.is_virtual ? (
              <Globe2 size={12} color="var(--ml-color-text-muted)" />
            ) : (
              <MapPin size={12} color="var(--ml-color-text-muted)" />
            )}
            <span>{whereSummary === 'Remote' ? 'Virtual / Remote' : whereSummary}</span>
          </div>
        )}
      </div>

      {opportunity.requirements && (
        <p
          style={{
            margin: 0,
            marginBottom: '0.85rem',
            fontSize: '0.76rem',
            lineHeight: '1.45',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          <strong style={{ color: 'var(--ml-color-text-primary)' }}>Good to know:</strong>{' '}
          {opportunity.requirements}
        </p>
      )}

      <div style={{ marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Volunteers
          </span>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: isFull ? 'var(--ml-color-success)' : 'var(--ml-color-text-muted)',
            }}
          >
            {filled}/{needed}
          </span>
        </div>
        <div style={{ height: '6px', borderRadius: '3px', background: CAPACITY_TRACK }}>
          <div
            style={{
              width: `${fillPct}%`,
              height: '100%',
              borderRadius: '3px',
              background: isFull ? 'var(--ml-color-success)' : 'var(--ml-accent-volunteers)',
              transition: 'width 0.4s ease',
            }}
          />
        </div>
      </div>

      {opportunity.id && (onToggleStatus || nonprofitId) ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.5rem' }}>
          {onToggleStatus && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => {
                void onToggleStatus(opportunity);
              }}
              style={{
                ...ACTION_BTN,
                borderColor: isActive
                  ? 'var(--ml-color-border-subtle)'
                  : 'var(--ml-accent-volunteers)',
                color: isActive ? 'var(--ml-color-text-muted)' : 'var(--ml-accent-volunteers)',
                opacity: isUpdating ? 0.6 : 1,
              }}
            >
              {isActive ? 'Move to Draft' : 'Publish Live'}
            </button>
          )}
          {nonprofitId && (
            <button type="button" onClick={handleCopySignupLink} style={ACTION_BTN}>
              {copied ? <Check size={12} /> : <Link2 size={12} />}
              {copied ? 'Copied Link' : 'Copy Signup Link'}
            </button>
          )}
        </div>
      ) : null}

      {opportunity.id ? (
        <div
          style={{
            marginTop: '0.85rem',
            borderTop: '1px solid var(--ml-color-border-subtle)',
            paddingTop: '0.6rem',
          }}
        >
          <button
            type="button"
            onClick={() => setShowSignups((open) => !open)}
            aria-expanded={showSignups}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'transparent',
              border: 0,
              padding: 0,
              cursor: 'pointer',
              fontFamily: FONT,
              fontSize: '0.8125rem',
              fontWeight: 650,
              color: 'var(--ml-color-text-muted)',
            }}
          >
            {showSignups ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {showSignups ? 'Hide signups' : 'Who signed up'}
          </button>
          {showSignups ? <SignupList opportunityId={opportunity.id} /> : null}
        </div>
      ) : null}
    </div>
  );
};
