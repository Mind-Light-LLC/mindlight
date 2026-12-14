import React from 'react';
import { motion } from 'framer-motion';
import { Clock, Sparkles } from 'lucide-react';
import { formatFundingAmount } from '@lib/utils/formatFunding';
import { inferCategory, CATEGORY_CONFIG } from '@lib/utils/grantCategory';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { grantFitBandColors, grantFitBandLabel } from '..';
import type { GrantCardProps } from './grant-card/types';
import { getLegacyMatchColor, getGrantTypeBadge } from './grant-card/helpers';
import GrantCardFitStrip from './grant-card/GrantCardFitStrip';
import GrantCardFeedback from './grant-card/GrantCardFeedback';

const GrantCard = ({ grant, onClick, onFeedback }: GrantCardProps) => {
  const daysUntilDeadline = grant.deadline
    ? Math.ceil((Number(new Date(grant.deadline)) - Number(new Date())) / (1000 * 60 * 60 * 24))
    : null;

  const matchScore = grant.match_score || 0;

  // V4: Prefer the deterministic fit band when present (server-scored).
  const fitBand = grant.fit_band || null;
  const hasDealbreaker = Boolean(grant.fit_dealbreaker);

  const matchStyle = fitBand
    ? { ...grantFitBandColors(fitBand), label: grantFitBandLabel(fitBand) }
    : getLegacyMatchColor(matchScore);

  const topReason =
    Array.isArray(grant.fit_reasons) && grant.fit_reasons.length > 0
      ? [...grant.fit_reasons]
          .filter((r) => r && (r.strength ?? 0) >= 0.4)
          .sort((a, b) => (b.strength ?? 0) - (a.strength ?? 0))[0]?.detail
      : null;

  const topWarning =
    Array.isArray(grant.fit_warnings) && grant.fit_warnings.length > 0
      ? grant.fit_warnings[0]?.message
      : null;

  // Deadline urgency color
  const getDeadlineColor = () => {
    if (daysUntilDeadline === null) return 'var(--ml-color-text-muted, #666)';
    if (daysUntilDeadline <= 7) return 'var(--ml-color-text-primary, #dc2626)';
    if (daysUntilDeadline <= 14) return 'var(--ml-color-text-primary, #f59e0b)';
    return 'var(--ml-color-text-primary, #1a1a1a)';
  };

  const typeBadge = getGrantTypeBadge(grant);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, boxShadow: '0 12px 24px rgba(0,0,0,0.05)' }}
      onClick={onClick}
      style={{
        ...neutralGlass(),
        borderRadius: '20px',
        padding: '1.5rem',
        cursor: 'pointer',
        position: 'relative',
        transition: 'all 0.3s ease',
      }}
    >
      {/* Top Row: Match Score + Grant Type + New Badge */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '1rem',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              background: matchStyle.bg,
              border: `1.5px solid ${matchStyle.border}`,
              color: matchStyle.text,
              padding: '0.4rem 0.75rem',
              borderRadius: '24px',
              fontSize: '0.75rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <span style={{ fontSize: '1rem', fontWeight: 600 }}>{matchScore}%</span>
            <span style={{ opacity: 0.8, fontSize: '0.6rem', letterSpacing: '0.05em' }}>
              {grant.resonance?.resonanceLevel || matchStyle.label}
            </span>
          </div>
          <div
            style={{
              background: typeBadge.bg,
              border: `1px solid ${typeBadge.border}`,
              color: typeBadge.color,
              padding: '0.3rem 0.6rem',
              borderRadius: '8px',
              fontSize: '0.6rem',
              fontWeight: '700',
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
            }}
          >
            {typeBadge.label}
          </div>
        </div>
        {grant.is_forecast ||
        grant.solicitation_parsed?.is_forecast ||
        grant.raw_data?.is_forecast ? (
          <div
            style={{
              ...accentGlass('#9B59B6'),
              color: 'var(--ml-color-text-primary, #bfdbfe)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.6rem',
              fontWeight: '700',
              padding: '0.3rem 0.65rem',
              borderRadius: '12px',
              border: '1px solid rgba(191, 219, 254, 0.3)',
            }}
          >
            <Clock size={11} /> UPCOMING
          </div>
        ) : grant.is_new ? (
          <div
            style={{
              ...accentGlass('#9B59B6'),
              color: 'var(--ml-color-text-primary, #D4AF37)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.6rem',
              fontWeight: '700',
              padding: '0.3rem 0.65rem',
              borderRadius: '12px',
              border: '1px solid rgba(212, 175, 55, 0.3)',
            }}
          >
            <Sparkles size={11} /> NEW
          </div>
        ) : null}
      </div>

      {/* V4: Fit reason strip — server-scored "why this fits / why review" */}
      {(topReason || topWarning) && (
        <GrantCardFitStrip
          topReason={topReason}
          topWarning={topWarning}
          hasDealbreaker={hasDealbreaker}
        />
      )}

      {/* Funder & Category & Title */}
      <div style={{ marginBottom: '0.75rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.3rem',
          }}
        >
          <div
            style={{
              fontSize: '0.65rem',
              color: '#888',
              fontWeight: '600',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {grant.funder_name}
          </div>
          {(() => {
            const cat = inferCategory(grant);
            const config = CATEGORY_CONFIG[cat];
            if (!config || cat === 'other') return null;
            return (
              <span
                style={{
                  fontSize: '0.55rem',
                  fontWeight: '700',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  background: `${config.color}11`,
                  color: config.color,
                  border: `1px solid ${config.color}22`,
                  whiteSpace: 'nowrap',
                }}
              >
                {config.emoji} {config.label}
              </span>
            );
          })()}
        </div>
        <h3
          style={{
            fontSize: '1rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            lineHeight: '1.35',
            marginBottom: 0,
          }}
        >
          {grant.title}
        </h3>
        {grant.geographic_focus && grant.geographic_focus.length > 0 ? (
          <div
            style={{
              fontSize: '0.72rem',
              color: '#888',
              marginTop: '0.35rem',
              lineHeight: 1.35,
            }}
          >
            {grant.geographic_focus.slice(0, 3).join(' · ')}
            {grant.geographic_focus.length > 3 ? ` · +${grant.geographic_focus.length - 3}` : ''}
          </div>
        ) : null}
      </div>

      {/* Concise Summary (2-line max) — uses summary field if available, falls back to description */}
      <div
        style={{
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #555)',
          lineHeight: '1.5',
          display: '-webkit-box',
          WebkitLineClamp: '2',
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          marginBottom: '0.75rem',
        }}
      >
        {grant.summary || grant.description || 'No description available.'}
      </div>

      {/* Stats Row */}
      <div
        style={{
          ...neutralGlass(),
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.75rem',
          padding: '0.75rem 0.85rem',
          borderRadius: '12px',
          marginBottom: '0.75rem',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.55rem',
              color: '#888',
              textTransform: 'uppercase',
              marginBottom: '0.15rem',
              letterSpacing: '0.05em',
            }}
          >
            Funding
          </div>
          <div
            style={{
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              fontSize: '0.95rem',
            }}
          >
            {grant.amount_max ? formatFundingAmount(grant.amount_max) : 'Variable'}
          </div>
        </div>
        <div>
          <div
            style={{
              fontSize: '0.55rem',
              color: '#888',
              textTransform: 'uppercase',
              marginBottom: '0.15rem',
              letterSpacing: '0.05em',
            }}
          >
            Deadline
          </div>
          <div
            style={{
              fontWeight: '700',
              color: getDeadlineColor(),
              fontSize: '0.95rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            {daysUntilDeadline !== null ? (
              daysUntilDeadline <= 30 ? (
                <>
                  <Clock size={13} /> {daysUntilDeadline}d
                </>
              ) : (
                new Date(grant.deadline).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })
              )
            ) : (
              'Rolling'
            )}
          </div>
        </div>
      </div>

      {/* Feedback — compact; detail modal holds full requirements */}
      <GrantCardFeedback grant={grant} onFeedback={onFeedback} />
    </motion.div>
  );
};

export default GrantCard;
