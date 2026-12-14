import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, Loader2, Plus, Shield, Lock, AlertTriangle } from 'lucide-react';
import { Elements } from '@stripe/react-stripe-js';
import { financialsApi } from '@api';
import { useStripeCheckout } from '@hooks/useStripeCheckout';
import { getStripePromise } from '@lib/stripeClient';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import OrgCardSetupForm from '../components/OrgCardSetupForm';
import WorkspaceBillingMetricsCards from '../components/WorkspaceBillingMetricsCards';
import { PLANS } from './admin-billing-view/constants';
import { normalizePlanId } from './admin-billing-view/helpers';
import Card from './admin-billing-view/Card';
import PlansGrid from './admin-billing-view/PlansGrid';
import InvoicesCard from './admin-billing-view/InvoicesCard';
import CheckoutCallout from './admin-billing-view/CheckoutCallout';
import { OrgLogo } from '@components/ui';

/**
 * AdminBillingView — Full billing management (upgrade, payment methods, invoices, usage)
 *
 * Card details are ROLE-GATED:
 *   - admin → sees last 4 digits, expiry, brand, can add/remove cards
 *   - staff → sees only that a card is saved (masked), no details, no add/remove
 */
const AdminBillingView = ({
  data,
  org,
  user: _user,
  onRefresh,
  userRole,
  summary,
  loadingSummary = false,
}) => {
  const { invoices, paymentMethods } = data;
  const currentPlan = normalizePlanId(org?.plan_type);
  const currentRank = PLANS.find((p) => p.id === currentPlan)?.rank ?? 0;
  const isAdmin = userRole === 'admin';
  const { redirectToCheckout, openBillingPortal, isRedirecting } = useStripeCheckout(org?.id);
  const [showAddCard, setShowAddCard] = useState(false);
  const [removingCardId, setRemovingCardId] = useState(null);
  const confirm = useConfirmDialog();

  const handlePlanSelect = (planId) => {
    if (planId === 'plus' || planId === 'pro' || planId === 'pro_max') redirectToCheckout(planId);
  };

  const handleRemoveCard = async (paymentMethodId) => {
    const confirmed = await confirm({
      title: 'Remove payment method?',
      message:
        'Remove this payment method? Your subscription will need a new card to continue billing.',
      confirmLabel: 'Remove Card',
      cancelLabel: 'Keep Card',
      variant: 'danger',
    });

    if (!confirmed) return;

    setRemovingCardId(paymentMethodId);
    try {
      const { error } = await financialsApi.removeOrgPaymentMethod({ paymentMethodId });
      if (error) throw error;
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: { message: 'Payment method removed', type: 'success' },
        }),
      );
      onRefresh();
    } catch {
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: { message: 'Failed to remove card', type: 'error' },
        }),
      );
    } finally {
      setRemovingCardId(null);
    }
  };

  const handleCardAdded = () => {
    setShowAddCard(false);
    onRefresh();
  };

  const stripePromise = getStripePromise();

  return (
    <div className="flex-col gap-6">
      {/* Mind Light Core Subscription — Organizational POV */}
      <div className="card flex-between p-7 px-8 shadow-sm">
        <div className="flex items-center gap-5">
          {/* Hotlinked from the org's own site in almost every case, so a dead
              URL falls back to the plate, not a broken glyph. */}
          <OrgLogo
            src={org?.logo_url}
            alt={org?.name}
            className="w-12 h-12 rounded-lg object-cover"
            fallback={<Shield size={24} className="text-gold" />}
            fallbackClassName="w-12 h-12 bg-gold-subtle rounded-lg flex-center"
          />
          <div>
            <h2
              className="text-primary m-0"
              style={{
                fontFamily: 'Fraunces, Georgia, serif',
                fontSize: '1.65rem',
                fontWeight: 500,
                letterSpacing: '-0.02em',
              }}
            >
              {org?.name || 'Your Organization'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-8">
          <div className="text-right">
            <div className="section-label mb-1">Plan Tier</div>
            <div className="text-md" style={{ fontWeight: 500, color: '#161411' }}>
              {PLANS.find((p) => p.id === currentPlan)?.name || 'Standard'}
            </div>
          </div>
          <div className="h-8 w-px bg-black opacity-10" />
          <div className="text-right">
            <div className="section-label mb-1">Billed via</div>
            <div className="text-md text-primary" style={{ fontWeight: 500 }}>
              Stripe
            </div>
          </div>
        </div>
      </div>

      {/* Plans Grid */}
      <PlansGrid
        currentPlan={currentPlan}
        currentRank={currentRank}
        isAdmin={isAdmin}
        isRedirecting={isRedirecting}
        handlePlanSelect={handlePlanSelect}
      />

      {summary ? <WorkspaceBillingMetricsCards summary={summary} /> : null}
      {loadingSummary ? (
        <Card>
          <div className="text-sm text-muted">Loading workspace usage summary…</div>
        </Card>
      ) : null}

      {/* Bottom Row: Payment + Invoices */}
      <div className="grid-2 gap-4">
        {/* ═══ Payment Method Card ═══ */}
        <Card>
          <div className="flex-between mb-4">
            <div className="flex items-center gap-2">
              <h3 className="text-md font-extrabold text-primary m-0">Payment Method</h3>
              {!isAdmin && (
                <div className="badge-error text-xxs px-sm rounded-full font-bold">
                  <Lock size={8} /> Admin Only
                </div>
              )}
            </div>
            {isAdmin && !showAddCard && (
              <button
                onClick={() => setShowAddCard(true)}
                className="btn-reset text-gold text-xs font-bold"
              >
                {paymentMethods.length > 0 ? 'Update' : 'Add Card'}
              </button>
            )}
          </div>

          <AnimatePresence mode="wait">
            {showAddCard && isAdmin ? (
              <motion.div
                key="add-card-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                {stripePromise ? (
                  <Elements stripe={stripePromise}>
                    <OrgCardSetupForm
                      nonprofitId={org?.id}
                      orgName={org?.name}
                      onSuccess={handleCardAdded}
                      onCancel={() => setShowAddCard(false)}
                    />
                  </Elements>
                ) : (
                  <div
                    style={{
                      padding: '1.5rem',
                      textAlign: 'center',
                      color: '#EF4444',
                      fontSize: '0.8rem',
                    }}
                  >
                    <AlertTriangle size={20} style={{ marginBottom: '0.5rem' }} />
                    <p>Stripe is not configured. Please check your environment variables.</p>
                  </div>
                )}
              </motion.div>
            ) : paymentMethods.length > 0 ? (
              <motion.div
                key="card-display"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '12px 0',
                    borderTop: '1px solid rgba(22, 20, 17, 0.12)',
                  }}
                >
                  {isAdmin ? (
                    <div>
                      <div style={{ fontSize: '0.95rem', color: '#161411' }}>
                        {paymentMethods[0].brand} ···· {paymentMethods[0].last4}
                      </div>
                      <div style={{ marginTop: 4, fontSize: '0.8rem', color: '#5b5349' }}>
                        Expires {String(paymentMethods[0].expMonth).padStart(2, '0')}/
                        {String(paymentMethods[0].expYear).slice(-2)}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div style={{ fontSize: '0.95rem', color: '#161411' }}>Card on file</div>
                      <div style={{ marginTop: 4, fontSize: '0.8rem', color: '#5b5349' }}>
                        Only admins can view details
                      </div>
                    </div>
                  )}
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveCard(paymentMethods[0].id)}
                      disabled={removingCardId === paymentMethods[0].id}
                      className="btn-reset"
                      title="Remove this card"
                      style={{ minHeight: 44, color: '#161411', fontSize: '0.82rem' }}
                    >
                      {removingCardId === paymentMethods[0].id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        'Remove'
                      )}
                    </button>
                  ) : null}
                </div>
                <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#5b5349' }}>
                  Card saved for automatic billing
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="empty-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div className="flex-col items-center gap-2 p-6 bg-gray-50 border-dashed rounded-lg">
                  <CreditCard size={28} className="opacity-10" />
                  <div className="text-sm font-semibold text-primary">No Payment Method</div>
                  <p className="text-xxs text-muted text-center max-w-200">
                    {isAdmin
                      ? 'Add a card to enable automatic billing for plan upgrades and future usage.'
                      : 'Ask an admin to add a payment method.'}
                  </p>
                  {isAdmin && (
                    <button
                      onClick={() => setShowAddCard(true)}
                      className="p-2 px-4 rounded-md bg-dark text-white text-xxs font-bold flex-center gap-1 btn-reset"
                    >
                      <Plus size={12} /> Add Card
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        {/* Invoices */}
        <InvoicesCard
          invoices={invoices}
          onViewAll={isAdmin && currentPlan !== 'free' ? () => openBillingPortal() : undefined}
        />
      </div>

      {/* Card-on-file checkout benefit callout */}
      <CheckoutCallout
        paymentMethods={paymentMethods}
        isAdmin={isAdmin}
        currentPlan={currentPlan}
        isRedirecting={isRedirecting}
        openBillingPortal={openBillingPortal}
      />
    </div>
  );
};

export default AdminBillingView;
