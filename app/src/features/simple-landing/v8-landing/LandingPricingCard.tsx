import React from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  HeartHandshake,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import pricingStyles from './landingPricing.module.css';
import type { PricingAudienceKey, PricingPlanCardSpec } from './pricingPlansData';
import { scrollToLandingSection } from './scrollHelpers';

const ROLE_TILE_META: Record<string, { icon: LucideIcon; color: string; bg: string }> = {
  Donors: { icon: HeartHandshake, color: '#be185d', bg: 'rgba(244, 114, 182, 0.14)' },
  Volunteers: { icon: CalendarCheck, color: '#0369a1', bg: 'rgba(56, 189, 248, 0.14)' },
  Beneficiaries: { icon: Users, color: '#0f766e', bg: 'rgba(45, 212, 191, 0.16)' },
};

export interface LandingPricingCardProps {
  audience: PricingAudienceKey;
  plan: PricingPlanCardSpec;
  reducedMotion: boolean;
  onOpenSchedule: () => void;
  onPrefetchSchedule?: () => void;
}

export function LandingPricingCard({
  audience,
  plan,
  reducedMotion,
  onOpenSchedule,
  onPrefetchSchedule,
}: LandingPricingCardProps): JSX.Element {
  const isGoldHighlight = Boolean(plan.highlighted || plan.popular);

  return (
    <article
      className={`${pricingStyles.pricingCard} ${
        isGoldHighlight ? pricingStyles.pricingCardHighlighted : ''
      }`}
    >
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 13.5,
              fontWeight: 800,
              letterSpacing: '-0.01em',
              color: '#09090b',
            }}
          >
            {plan.name}
          </span>
          {plan.popular ? (
            <span className={pricingStyles.badgePill}>
              <Sparkles size={11} aria-hidden="true" />
              <span>{audience === 'community' ? 'Always free' : 'Most popular'}</span>
            </span>
          ) : null}
        </div>

        {plan.price ? (
          <div className={pricingStyles.priceRow}>
            <span className={pricingStyles.priceAmount}>{plan.price}</span>
            {plan.unit ? <span className={pricingStyles.priceUnit}>{plan.unit}</span> : null}
          </div>
        ) : (
          <div className={pricingStyles.priceRow}>
            <span className={pricingStyles.priceAmountTalk}>Let&apos;s talk</span>
          </div>
        )}

        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: isGoldHighlight ? '#8a6612' : '#71717a',
            marginTop: 6,
          }}
        >
          {plan.note}
        </div>

        <p
          style={{
            margin: '12px 0 0',
            fontSize: 14,
            lineHeight: 1.5,
            color: '#3f3f46',
          }}
        >
          {plan.desc}
        </p>

        {plan.roleHighlights ? (
          <div className={pricingStyles.rolesGrid}>
            {plan.roleHighlights.map((item) => {
              const meta = ROLE_TILE_META[item.role] ?? {
                icon: Sparkles,
                color: '#8a6612',
                bg: 'rgba(212, 175, 55, 0.14)',
              };
              const Icon = meta.icon;
              return (
                <div key={item.role} className={pricingStyles.roleTile}>
                  <div className={pricingStyles.roleTileHead}>
                    <span
                      className={pricingStyles.roleIconChip}
                      style={{ color: meta.color, background: meta.bg }}
                      aria-hidden="true"
                    >
                      <Icon size={15} />
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color: '#09090b',
                      }}
                    >
                      {item.role}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 12.5,
                      lineHeight: 1.48,
                      color: '#3f3f46',
                    }}
                  >
                    {item.summary}
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}

        <ul
          role="list"
          className={`${pricingStyles.featureList} ${
            audience === 'community' ? pricingStyles.featureListTwoByTwo : ''
          }`}
        >
          {plan.features.map((f) => (
            <li key={f} className={pricingStyles.featureItem} style={{ color: '#27272a' }}>
              <span className={pricingStyles.checkDot} aria-hidden="true">
                <Check size={11} strokeWidth={3} />
              </span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onPointerEnter={plan.action === 'schedule' ? onPrefetchSchedule : undefined}
        onFocus={plan.action === 'schedule' ? onPrefetchSchedule : undefined}
        onClick={() =>
          plan.action === 'schedule'
            ? onOpenSchedule()
            : scrollToLandingSection('#sec-hero', reducedMotion)
        }
        className={`${pricingStyles.ctaBtn} ${isGoldHighlight ? pricingStyles.ctaBtnFeatured : ''}`}
      >
        <span>{plan.cta}</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </article>
  );
}
