import React, { useState } from 'react';
import { useStripePricing } from '@hooks/useStripePricing';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';
import { normalizePlanTier, type BillingInterval, type PlanTier } from './planCatalog';
import { PlanCard } from './PlanCard';
import { PlanDetail } from './PlanDetail';

export type PlanGridProps = {
  currentPlan: string;
  isRedirecting: boolean;
  onSelectPlan: (planId: string, interval: BillingInterval) => void;
  onManage: () => void;
};

const IntervalToggle: React.FC<{
  interval: BillingInterval;
  onChange: (interval: BillingInterval) => void;
}> = ({ interval, onChange }) => (
  <div
    role="group"
    aria-label="Billing interval"
    style={{
      display: 'inline-flex',
      background: T.surface,
      border: `1px solid ${T.borderSubtle}`,
      borderRadius: 9999,
      padding: 3,
    }}
  >
    {(
      [
        { value: 'month', label: 'Monthly' },
        { value: 'year', label: 'Annual' },
      ] as const
    ).map(({ value, label }) => {
      const active = interval === value;
      return (
        <button
          key={value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(value)}
          style={{
            border: 'none',
            borderRadius: 9999,
            padding: '0.4rem 0.85rem',
            fontSize: '0.74rem',
            fontWeight: 700,
            fontFamily: T.font,
            cursor: 'pointer',
            background: active ? T.card : 'transparent',
            color: active ? T.ink : T.muted,
            boxShadow: active ? T.shadowSoft : 'none',
          }}
        >
          {label}
          {value === 'year' && <span style={{ color: T.success, fontWeight: 800 }}> save 17%</span>}
        </button>
      );
    })}
  </div>
);

/**
 * Plans, compact-first: three slim cards, and selecting one opens that plan's
 * full detail (features, enforced limits, and the applicable action) below.
 */
export const PlanGrid: React.FC<PlanGridProps> = ({
  currentPlan,
  isRedirecting,
  onSelectPlan,
  onManage,
}) => {
  const { tiers, isLoading } = useStripePricing() as {
    tiers: PlanTier[];
    isLoading: boolean;
  };
  const [interval, setInterval] = useState<BillingInterval>('month');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const normalizedCurrent = normalizePlanTier(currentPlan);
  const selected = tiers.find((tier) => tier.id === selectedId) ?? null;

  const toggle = (planId: string) => {
    setSelectedId((prev) => (prev === planId ? null : planId));
  };

  return (
    <SettingsSection
      title="Plans"
      description="Select a plan to see everything it includes."
      actions={<IntervalToggle interval={interval} onChange={setInterval} />}
      bare
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.9rem',
          opacity: isLoading ? 0.6 : 1,
          transition: 'opacity 0.3s ease',
        }}
      >
        {tiers.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            interval={interval}
            isCurrentPlan={normalizedCurrent === plan.id}
            isExpanded={selectedId === plan.id}
            onToggle={toggle}
          />
        ))}
      </div>
      {selected && (
        <div style={{ marginTop: '0.9rem' }}>
          <PlanDetail
            plan={selected}
            interval={interval}
            currentPlan={currentPlan}
            isRedirecting={isRedirecting}
            onSelectPlan={onSelectPlan}
            onManage={onManage}
          />
        </div>
      )}
    </SettingsSection>
  );
};
