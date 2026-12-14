import React from 'react';
import { ChevronDown } from 'lucide-react';
import { SETTINGS_THEME as T } from '../shell';
import {
  formatPlanPrice,
  PLAN_TAGS,
  TIER_COLOR,
  TIER_TINT,
  type BillingInterval,
  type PlanTier,
} from './planCatalog';

export type { PlanTier, PlanFeature } from './planCatalog';

export type PlanCardProps = {
  plan: PlanTier;
  interval: BillingInterval;
  isCurrentPlan: boolean;
  isExpanded: boolean;
  onToggle: (planId: string) => void;
};

void TIER_COLOR;
void TIER_TINT;

/**
 * Compact plan card: name, tag chips, and price. The full feature list
 * lives in PlanDetail, opened by selecting the card.
 */
export const PlanCard: React.FC<PlanCardProps> = ({
  plan,
  interval,
  isCurrentPlan,
  isExpanded,
  onToggle,
}) => {
  const { amount, per } = formatPlanPrice(plan, interval);

  return (
    <button
      type="button"
      onClick={() => onToggle(plan.id)}
      aria-expanded={isExpanded}
      aria-controls={`plan-detail-${plan.id}`}
      style={{
        position: 'relative',
        background: T.card,
        border: `1px solid ${isCurrentPlan || isExpanded ? T.gold : T.borderSubtle}`,
        boxShadow: isExpanded ? `0 0 0 1px ${T.gold}` : T.shadowSoft,
        borderRadius: 16,
        padding: 0,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        textAlign: 'left',
        cursor: 'pointer',
        fontFamily: T.font,
        color: T.ink,
      }}
    >
      <span
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          padding: '1.1rem 1.15rem',
          flex: 1,
        }}
      >
        {isCurrentPlan && (
          <span
            style={{
              alignSelf: 'flex-start',
              borderRadius: 9999,
              padding: '0.15rem 0.6rem',
              fontSize: '0.62rem',
              fontWeight: 800,
              background: T.gold,
              color: '#ffffff',
            }}
          >
            Current plan
          </span>
        )}
        <span style={{ fontSize: '1rem', fontWeight: 700 }}>{plan.name}</span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {(PLAN_TAGS[plan.id] || []).map((tag) => (
            <span
              key={tag}
              style={{
                borderRadius: 9999,
                padding: '0.15rem 0.55rem',
                fontSize: '0.66rem',
                fontWeight: 700,
                background: T.surface,
                color: T.muted,
              }}
            >
              {tag}
            </span>
          ))}
        </span>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem' }}>
          <span style={{ fontSize: '1.45rem', fontWeight: 700 }}>{amount}</span>
          <span style={{ fontSize: '0.74rem', color: T.muted }}>{per}</span>
        </span>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            marginTop: 'auto',
            fontSize: '0.74rem',
            fontWeight: 700,
            color: T.gold,
          }}
        >
          View details
          <ChevronDown
            size={13}
            aria-hidden
            style={{
              transition: 'transform 0.15s ease',
              transform: isExpanded ? 'rotate(180deg)' : 'none',
            }}
          />
        </span>
      </span>
    </button>
  );
};
