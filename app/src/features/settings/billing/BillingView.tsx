import React from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useStripeCheckout } from '@hooks/useStripeCheckout';
import { SettingsGroup, SettingsPanelHeader, SettingsRow, SETTINGS_THEME as T } from '../shell';
import { useBillingFinancials } from './useBillingFinancials';
import { PLAN_LABEL, normalizePlanTier, type BillingInterval } from './planCatalog';
import { BillingHeader } from './BillingHeader';
import { BillingStatusBanner } from './BillingStatusBanner';
import { PlanGrid } from './PlanGrid';
import { TopupPackCard } from './TopupPackCard';
import { PaymentMethodCard } from './PaymentMethodCard';
import { InvoicesCard } from './InvoicesCard';

export type BillingViewProps = {
  nonprofit?: Record<string, unknown> | null;
  team?: Array<Record<string, unknown>>;
  /** Accepted for shell compatibility; the rail owns navigation. */
  onBack?: () => void;
};

type BillingWorkspaceContext = {
  planTier?: string;
  nonprofitId?: string;
  isAdminOrFounder?: boolean;
  isPlatformAdmin?: boolean;
  orgFeatureFlags?: {
    flags?: Record<string, boolean | undefined>;
    overrides?: Record<string, boolean | undefined>;
  };
};

/** Billing panel: workspace identity, plan selection, usage top-up packs, payment method, and invoices. */
const BillingView: React.FC<BillingViewProps> = ({ nonprofit, team = [] }) => {
  const workspace = useWorkspace() as BillingWorkspaceContext;
  const np = nonprofit ?? {};
  const npId = typeof np.id === 'string' ? np.id : undefined;
  const nonprofitId = workspace?.nonprofitId || npId;
  const subscriptionStatus =
    typeof np.subscription_status === 'string' ? np.subscription_status : null;
  const normalizedSubStatus = (subscriptionStatus ?? '').trim().toLowerCase();
  const isPausedByDunning = normalizedSubStatus === 'unpaid' || normalizedSubStatus === 'canceled';
  const rawPlan = workspace?.planTier || (typeof np.plan_type === 'string' ? np.plan_type : 'free');
  const currentPlan = isPausedByDunning ? 'free' : rawPlan;
  const stripeCustomerId = typeof np.stripe_customer_id === 'string' ? np.stripe_customer_id : null;
  const isAdmin =
    workspace?.isAdminOrFounder !== undefined
      ? Boolean(workspace.isAdminOrFounder || workspace.isPlatformAdmin)
      : true;
  const topupsKilled =
    workspace?.orgFeatureFlags?.overrides?.['billing.usage_topup_packs_v1'] === false ||
    workspace?.orgFeatureFlags?.flags?.['billing.usage_topup_packs_v1'] === false;

  const { redirectToCheckout, openBillingPortal, isRedirecting } = useStripeCheckout(
    nonprofitId,
  ) as {
    redirectToCheckout: (planType?: string, interval?: string) => void;
    openBillingPortal: () => void;
    isRedirecting: boolean;
  };
  const { invoices, paymentMethods, loading } = useBillingFinancials(stripeCustomerId);

  const normalizedTier = normalizePlanTier(currentPlan);
  const paid = normalizedTier !== 'free';
  const planLabel = PLAN_LABEL[currentPlan] || PLAN_LABEL[normalizedTier] || 'Standard';
  const seatCount = Array.isArray(team) && team.length > 0 ? team.length : 1;

  const primaryCard = paymentMethods[0] as
    { brand?: string; last4?: string; exp_month?: number; exp_year?: number } | undefined;
  const paymentSummary =
    primaryCard && primaryCard.last4
      ? `${(primaryCard.brand || 'Card').toUpperCase()} ending in ${primaryCard.last4}`
      : 'No payment method on file.';

  const latestInvoice = invoices[0] as
    { number?: string; status?: string; amount_paid?: number } | undefined;
  const invoiceSummary = latestInvoice
    ? `${latestInvoice.number || 'Latest invoice'} (${latestInvoice.status || 'paid'}) · ${invoices.length} total`
    : 'Receipts and paid invoices appear here once billed.';

  const handleSelectPlan = (planId: string, interval: BillingInterval = 'month') => {
    if (!isAdmin) return;
    // Downgrading to Standard means canceling the subscription: Stripe portal.
    if (planId === 'free') {
      if (paid || Boolean(stripeCustomerId)) openBillingPortal();
      return;
    }
    // Already on a paid plan changing tiers: the Stripe portal handles proration.
    if (paid) {
      openBillingPortal();
      return;
    }
    redirectToCheckout(planId, interval);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', fontFamily: T.font }}>
      <SettingsPanelHeader title="Billing" />

      <BillingStatusBanner
        subscriptionStatus={subscriptionStatus}
        isAdmin={isAdmin}
        isRedirecting={isRedirecting}
        onManage={openBillingPortal}
      />

      <BillingHeader
        nonprofit={np}
        planTier={currentPlan}
        onManage={openBillingPortal}
        isRedirecting={isRedirecting}
      />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          border: `1px solid ${T.borderSubtle}`,
          borderRadius: T.radiusGroup,
          background: T.card,
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '1rem 1.15rem', borderRight: `1px solid ${T.borderSubtle}` }}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: T.muted,
            }}
          >
            Plan
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: T.ink, marginTop: 4 }}>
            {planLabel}
          </div>
          <div style={{ fontSize: '0.76rem', color: T.muted, marginTop: 2 }}>
            {normalizedSubStatus === 'past_due'
              ? 'Payment retry in progress'
              : paid
                ? 'Active subscription'
                : '$0 forever'}
          </div>
        </div>

        <div style={{ padding: '1rem 1.15rem', borderRight: `1px solid ${T.borderSubtle}` }}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: T.muted,
            }}
          >
            Team
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: T.ink, marginTop: 4 }}>
            {seatCount} active
          </div>
          <div style={{ fontSize: '0.76rem', color: T.muted, marginTop: 2 }}>
            all team members included · no seat cap
          </div>
        </div>

        <div style={{ padding: '1rem 1.15rem' }}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: T.muted,
            }}
          >
            Phil channels
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: T.gold, marginTop: 4 }}>
            {paid ? 'Web, text & voice' : 'Plus and up'}
          </div>
          <div style={{ fontSize: '0.76rem', color: T.muted, marginTop: 2 }}>
            iMessage and live voice on Plus and up
          </div>
        </div>
      </div>

      <SettingsGroup title="Subscription details">
        <SettingsRow first label="Payment method" description={paymentSummary} />
        <SettingsRow label="Invoices" description={invoiceSummary} />
        <SettingsRow
          label="Change plan or cancel"
          description="Switches prorate through Stripe. Your records stay yours either way."
          control={
            <button
              type="button"
              onClick={() => (paid ? openBillingPortal() : redirectToCheckout('plus', 'month'))}
              disabled={!isAdmin || isRedirecting}
              title={!isAdmin ? 'Only workspace admins can change the plan' : undefined}
              style={{
                minHeight: 40,
                padding: '0.42rem 0.9rem',
                borderRadius: T.radiusPill,
                border: `1px solid ${T.borderStrong}`,
                background: T.card,
                color: !isAdmin ? T.muted : T.ink,
                fontFamily: T.font,
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: !isAdmin || isRedirecting ? 'default' : 'pointer',
              }}
            >
              Change plan
            </button>
          }
        />
      </SettingsGroup>

      <PlanGrid
        currentPlan={currentPlan}
        isRedirecting={isRedirecting}
        onSelectPlan={handleSelectPlan}
        onManage={openBillingPortal}
      />

      {!topupsKilled && <TopupPackCard nonprofitId={nonprofitId} isAdmin={isAdmin} />}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.5rem',
        }}
      >
        <PaymentMethodCard
          nonprofitId={nonprofitId}
          paymentMethods={paymentMethods}
          loading={loading}
        />
        <InvoicesCard invoices={invoices} loading={loading} />
      </div>
    </div>
  );
};

export default BillingView;
