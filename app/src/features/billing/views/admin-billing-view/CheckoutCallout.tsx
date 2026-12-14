import React from 'react';
import { motion } from 'framer-motion';
import { Receipt, Loader2 } from 'lucide-react';
import type { BillingPaymentMethod } from '../../billing-page/billingPageTypes';

interface CheckoutCalloutProps {
  paymentMethods: BillingPaymentMethod[];
  isAdmin: boolean;
  currentPlan: string;
  isRedirecting: boolean;
  openBillingPortal: () => void;
}

const CheckoutCallout = ({
  paymentMethods,
  isAdmin,
  currentPlan,
  isRedirecting,
  openBillingPortal,
}: CheckoutCalloutProps) => {
  if (paymentMethods.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      style={{
        padding: '1.1rem 0',
        borderTop: '1px solid rgba(22, 20, 17, 0.12)',
      }}
    >
      <div className="flex items-center gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="flex-1" style={{ minWidth: '200px' }}>
          <div className="text-sm text-primary" style={{ fontWeight: 500 }}>
            Instant Checkout Enabled
          </div>
          <div className="text-xxs mt-1" style={{ color: '#52525b' }}>
            Your saved card enables one-click plan upgrades, automatic renewals, and seamless
            billing adjustments when pricing changes.
          </div>
        </div>
        {isAdmin && currentPlan !== 'free' && (
          <button
            type="button"
            onClick={() => openBillingPortal()}
            disabled={isRedirecting}
            className="btn-reset whitespace-nowrap"
            style={{
              minHeight: '44px',
              padding: '0 14px',
              border: '1px solid #161411',
              background: 'transparent',
              color: '#161411',
              fontSize: '0.82rem',
              fontWeight: 600,
              opacity: isRedirecting ? 0.6 : 1,
            }}
          >
            {isRedirecting ? (
              <>
                <Loader2 size={12} className="animate-spin" /> Opening...
              </>
            ) : (
              <>
                <Receipt size={12} /> Manage Subscription
              </>
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
};

export default CheckoutCallout;
