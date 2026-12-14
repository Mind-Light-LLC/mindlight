import type { PhilPlanTierChoice } from './philFirstRunPlanOptions';
import { philFirstRunPlanOptions } from './philFirstRunPlanOptions';
import type { PhilRecurringSubscriptionDraft } from './PhilFirstRunOnboardingCard';
import {
  chipStyle,
  ghostActionStyle,
  hintStyle,
  inputStyle,
  sectionStyle,
  sectionTitleStyle,
} from './philFirstRunOnboardingStyles';

const SOFTWARE_TOOLS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'quickbooks', label: 'QuickBooks' },
  { id: 'littlegreenlight', label: 'Little Green Light' },
  { id: 'bloomerang', label: 'Bloomerang' },
  { id: 'donorperfect', label: 'DonorPerfect' },
  { id: 'salesforce', label: 'Salesforce' },
  { id: 'stripe', label: 'Stripe' },
  { id: 'plaid', label: 'Plaid / Bank Feed' },
  { id: 'google_workspace', label: 'Google Workspace' },
  { id: 'csv', label: 'CSV / Spreadsheets' },
];

export interface PhilFirstRunToolsSectionProps {
  selectedTools: readonly string[];
  onToggleTool: (toolId: string) => void;
  recurringSubscriptions: readonly PhilRecurringSubscriptionDraft[];
  onAddSubscription: () => void;
  onUpdateSubscription: (index: number, patch: Partial<PhilRecurringSubscriptionDraft>) => void;
  selectedPlanTier: PhilPlanTierChoice;
  onSelectPlan: (plan: PhilPlanTierChoice) => void;
}

export function PhilFirstRunToolsSection({
  selectedTools,
  onToggleTool,
  recurringSubscriptions,
  onAddSubscription,
  onUpdateSubscription,
  selectedPlanTier,
  onSelectPlan,
}: PhilFirstRunToolsSectionProps) {
  const planOptions = philFirstRunPlanOptions();
  return (
    <section style={sectionStyle}>
      <span style={sectionTitleStyle}>3. Active subscriptions and connected tools</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        {SOFTWARE_TOOLS.map((tool) => {
          const active = selectedTools.includes(tool.id);
          return (
            <button
              key={tool.id}
              type="button"
              aria-pressed={active}
              data-testid={`phil-setup-tool-${tool.id}`}
              onClick={() => onToggleTool(tool.id)}
              style={{
                ...chipStyle,
                fontWeight: active ? 700 : 500,
                borderColor: active
                  ? 'var(--ml-color-accent-gold, #8b6c2f)'
                  : 'var(--ml-color-border-subtle, #dddbda)',
              }}
            >
              {tool.label}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={hintStyle}>
          Recurring vendor or software subscriptions (for financial tracking)
        </span>
        <button
          type="button"
          data-testid="phil-setup-add-subscription"
          onClick={onAddSubscription}
          style={ghostActionStyle}
        >
          + Add subscription
        </button>
      </div>
      {recurringSubscriptions.map((sub, idx) => (
        <div
          key={idx}
          style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.45rem' }}
        >
          <input
            data-testid={`phil-setup-sub-vendor-${idx}`}
            value={sub.vendor}
            onChange={(event) => onUpdateSubscription(idx, { vendor: event.target.value })}
            placeholder="Vendor or software (e.g. QuickBooks)"
            style={inputStyle}
          />
          <input
            data-testid={`phil-setup-sub-amount-${idx}`}
            value={sub.amount}
            onChange={(event) => onUpdateSubscription(idx, { amount: event.target.value })}
            placeholder="$ / period"
            style={inputStyle}
          />
          <button
            type="button"
            aria-label="Billing cycle"
            data-testid={`phil-setup-sub-cadence-${idx}`}
            onClick={() =>
              onUpdateSubscription(idx, {
                cadence: sub.cadence === 'monthly' ? 'annual' : 'monthly',
              })
            }
            style={{ ...inputStyle, cursor: 'pointer', fontWeight: 600 }}
          >
            {sub.cadence === 'annual' ? 'Annual' : 'Monthly'}
          </button>
        </div>
      ))}
      {planOptions.length > 0 ? (
        <>
          <span style={hintStyle}>Mind Light workspace plan</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
            {planOptions.map((plan) => {
              const active = selectedPlanTier === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`phil-setup-plan-${plan.id}`}
                  onClick={() => onSelectPlan(plan.id)}
                  style={{
                    ...chipStyle,
                    textAlign: 'left',
                    padding: '0.55rem 0.65rem',
                    fontWeight: active ? 700 : 500,
                    borderColor: active
                      ? 'var(--ml-color-accent-gold, #8b6c2f)'
                      : 'var(--ml-color-border-subtle, #dddbda)',
                  }}
                >
                  <div style={{ fontSize: '12px' }}>{plan.label}</div>
                  <div style={{ fontSize: '11px', color: 'var(--ml-color-text-muted, #6b6560)' }}>
                    {plan.detail}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
