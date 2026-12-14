import React, { lazy, Suspense, useState } from 'react';
import { Check, ExternalLink, Loader2 } from 'lucide-react';
import { ENTERPRISE_CALENDLY_URL } from '@hooks/useStripePricing';

// eslint-disable-next-line no-restricted-syntax -- split MindLightScheduler out of the settings billing chunk until Enterprise scheduling opens.
const loadMindLightScheduler = () => import('@features/marketing');
const LazyMindLightScheduler = lazy(() =>
  loadMindLightScheduler().then((m) => ({ default: m.MindLightScheduler })),
);
import { SETTINGS_THEME as T } from '../shell';
import {
  detailFeatures,
  formatPlanPrice,
  normalizePlanTier,
  PLAN_LIMITS,
  type BillingInterval,
  type PlanTier,
} from './planCatalog';

export type PlanDetailProps = {
  plan: PlanTier;
  interval: BillingInterval;
  currentPlan: string;
  isRedirecting: boolean;
  onSelectPlan: (planId: string, interval: BillingInterval) => void;
  onManage: () => void;
};

const pillButton = (variant: 'primary' | 'ghost' | 'quiet'): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.55rem 1.1rem',
  borderRadius: 9999,
  fontSize: '0.78rem',
  fontWeight: 700,
  fontFamily: T.font,
  cursor: variant === 'quiet' ? 'default' : 'pointer',
  background: variant === 'primary' ? T.gold : variant === 'quiet' ? T.surface : T.card,
  color: variant === 'primary' ? '#ffffff' : variant === 'quiet' ? T.muted : T.ink,
  border: variant === 'ghost' ? `1px solid ${T.borderStrong}` : '1px solid transparent',
});

/**
 * Expanded view for the selected plan: what it includes beside the enforced
 * limits, then the one action that applies from the current plan.
 */
export const PlanDetail: React.FC<PlanDetailProps> = ({
  plan,
  interval,
  currentPlan,
  isRedirecting,
  onSelectPlan,
  onManage,
}) => {
  const [showCalendly, setShowCalendly] = useState(false);
  const isCurrent = normalizePlanTier(currentPlan) === plan.id;
  const currentPaid = normalizePlanTier(currentPlan) !== 'free';
  const isEnterprise = plan.id === 'enterprise';
  const { amount, per } = formatPlanPrice(plan, interval);
  const features = detailFeatures(plan.features);
  const limits = PLAN_LIMITS[plan.id] || [];

  const hint = isEnterprise
    ? 'Choose a 30-minute slot right here for custom Enterprise pricing.'
    : isCurrent
      ? 'You are on this plan. Seat changes and plan switches are prorated by Stripe.'
      : plan.id === 'free'
        ? 'Downgrades take effect at the end of the current billing cycle. Your data stays.'
        : currentPaid
          ? 'Plan switches apply immediately; Stripe prorates the difference for this cycle.'
          : 'Upgrades apply immediately; Stripe prorates the difference for this cycle.';

  const ctaLabel = isEnterprise
    ? 'Choose a Time to Meet'
    : plan.id === 'free'
      ? 'Downgrade to Standard'
      : `${currentPaid ? 'Switch' : 'Upgrade'} to ${plan.name}`;

  return (
    <section
      id={`plan-detail-${plan.id}`}
      aria-label={`${plan.name} plan details`}
      style={{
        background: T.card,
        border: `1px solid ${T.gold}`,
        borderRadius: 16,
        boxShadow: T.shadowSoft,
        padding: '1.4rem',
        fontFamily: T.font,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '1.05rem', fontWeight: 700, color: T.ink }}>{plan.name}</span>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem' }}>
          <span style={{ fontSize: '1.05rem', fontWeight: 700, color: T.ink }}>{amount}</span>
          <span style={{ fontSize: '0.76rem', color: T.muted }}>{per}</span>
        </span>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.5rem',
          marginTop: '1rem',
        }}
      >
        <div>
          <h4 style={colHeadStyle}>What&apos;s included</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {features.map((feature, idx) => {
              const isString = typeof feature === 'string';
              const label = isString ? feature : feature.label;
              const included = isString ? true : feature.included !== false;
              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.5rem',
                    opacity: included ? 1 : 0.45,
                  }}
                >
                  <Check
                    size={13}
                    color={included ? T.success : T.muted}
                    strokeWidth={3}
                    style={{ marginTop: 2, flexShrink: 0 }}
                    aria-hidden
                  />
                  <span style={{ fontSize: '0.78rem', color: T.ink, lineHeight: 1.4 }}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <h4 style={colHeadStyle}>Limits &amp; quotas</h4>
          <div>
            {limits.map((row, idx) => (
              <div
                key={row.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.4rem 0',
                  borderTop: idx === 0 ? 'none' : `1px solid ${T.borderSubtle}`,
                  fontSize: '0.78rem',
                }}
              >
                <span style={{ color: T.muted }}>{row.label}</span>
                <span style={{ color: T.ink, fontWeight: 600, textAlign: 'right' }}>
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginTop: '1.2rem',
          paddingTop: '1rem',
          borderTop: `1px solid ${T.borderSubtle}`,
        }}
      >
        <span style={{ flex: 1, minWidth: 200, fontSize: '0.74rem', color: T.muted }}>{hint}</span>
        {isCurrent ? (
          <>
            <button type="button" disabled style={pillButton('quiet')}>
              <Check size={14} aria-hidden /> Your current plan
            </button>
            {currentPaid && (
              <button
                type="button"
                onClick={onManage}
                disabled={isRedirecting}
                style={pillButton('ghost')}
              >
                <ExternalLink size={13} aria-hidden /> Manage on Stripe
              </button>
            )}
          </>
        ) : isEnterprise ? (
          <button
            type="button"
            aria-expanded={showCalendly}
            onClick={() => setShowCalendly((prev) => !prev)}
            style={pillButton('primary')}
          >
            {ctaLabel}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectPlan(plan.id, interval)}
            disabled={isRedirecting}
            style={{
              ...pillButton(plan.id === 'free' ? 'ghost' : 'primary'),
              opacity: isRedirecting ? 0.75 : 1,
            }}
          >
            {isRedirecting ? (
              <>
                <Loader2 size={14} className="animate-spin" aria-hidden /> Redirecting
              </>
            ) : (
              ctaLabel
            )}
          </button>
        )}
      </div>
      {isEnterprise && showCalendly && (
        <div style={{ marginTop: '1rem' }}>
          <Suspense fallback={null}>
            <LazyMindLightScheduler
              calendlyUrl={ENTERPRISE_CALENDLY_URL}
              title="Enterprise · Choose a time to meet"
              tone="auto"
              onClose={() => setShowCalendly(false)}
              iframeTitle="Enterprise Pricing Calendly Scheduling"
            />
          </Suspense>
        </div>
      )}
    </section>
  );
};

const colHeadStyle: React.CSSProperties = {
  margin: '0 0 0.6rem',
  fontSize: '0.66rem',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.07em',
  color: T.muted,
};
