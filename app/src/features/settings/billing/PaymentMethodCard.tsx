import React, { useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { financialsApi } from '@api/domains/financials';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';
import type { PaymentMethod } from './useBillingFinancials';

export type PaymentMethodCardProps = {
  nonprofitId: string | undefined;
  paymentMethods: PaymentMethod[];
  loading: boolean;
};

export const PaymentMethodCard: React.FC<PaymentMethodCardProps> = ({
  nonprofitId,
  paymentMethods,
  loading,
}) => {
  const alertDialog = useAlertDialog();
  const [updating, setUpdating] = useState(false);
  const card = paymentMethods[0];

  const handleUpdate = async () => {
    if (!nonprofitId) return;
    setUpdating(true);
    try {
      const { data, error } = await financialsApi.createDonorSetupSession({
        nonprofitId,
        returnUrl: window.location.href,
      });
      if (error) throw new Error(error.message);
      if (data?.url) window.location.href = data.url;
    } catch (err) {
      console.error('Failed to start setup session:', err);
      alertDialog({
        title: 'Something went wrong',
        message: 'Could not start setup session. Please try again.',
        variant: 'error',
      });
      setUpdating(false);
    }
  };

  const updateButton = (
    <button
      type="button"
      onClick={handleUpdate}
      disabled={updating}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.5rem 1rem',
        borderRadius: 9999,
        fontSize: '0.76rem',
        fontWeight: 700,
        fontFamily: T.font,
        background: T.card,
        color: T.ink,
        border: `1px solid ${T.borderStrong}`,
        cursor: updating ? 'default' : 'pointer',
        opacity: updating ? 0.7 : 1,
      }}
    >
      {updating ? (
        <>
          <Loader2 size={13} className="animate-spin" aria-hidden /> Redirecting
        </>
      ) : (
        'Update payment method'
      )}
    </button>
  );

  return (
    <SettingsSection title="Payment method">
      <div style={{ padding: '1.1rem 1.25rem' }}>
        {loading ? (
          <div style={{ padding: '1.5rem', display: 'flex', justifyContent: 'center' }}>
            <Loader2 size={22} style={{ color: T.gold }} className="animate-spin" />
          </div>
        ) : card ? (
          <div
            style={{
              background: 'linear-gradient(135deg, #1a1a17, #3a3a34)',
              borderRadius: 14,
              padding: '1.15rem 1.3rem',
              color: T.muted,
              maxWidth: 340,
              display: 'flex',
              flexDirection: 'column',
              gap: '1.2rem',
              boxShadow: '0 4px 24px rgba(18,16,12,0.12)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: '0.62rem',
                  letterSpacing: '0.12em',
                  color: 'rgba(245,239,224,0.6)',
                  fontWeight: 700,
                }}
              >
                MIND LIGHT
              </span>
              <span
                style={{
                  fontWeight: 800,
                  fontStyle: 'italic',
                  letterSpacing: '0.02em',
                  textTransform: 'uppercase',
                  fontSize: '0.85rem',
                }}
              >
                {card.brand}
              </span>
            </div>
            <div
              style={{
                fontSize: '1rem',
                fontWeight: 600,
                letterSpacing: '0.14em',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              •••• •••• •••• {card.last4}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: '0.62rem',
                  letterSpacing: '0.12em',
                  color: 'rgba(245,239,224,0.6)',
                  fontWeight: 700,
                }}
              >
                EXPIRES {String(card.expMonth ?? '').padStart(2, '0')}/
                {String(card.expYear ?? '').slice(-2)}
              </span>
              <CreditCard size={20} style={{ color: T.gold }} aria-hidden />
            </div>
          </div>
        ) : (
          <div
            style={{
              border: `1px dashed ${T.borderStrong}`,
              borderRadius: 12,
              padding: '1.6rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.6rem',
              textAlign: 'center',
            }}
          >
            <CreditCard size={26} style={{ color: T.muted }} aria-hidden />
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: T.ink }}>
              No payment method
            </div>
            <div style={{ fontSize: '0.75rem', color: T.muted, maxWidth: 280 }}>
              Add a card for fast checkouts and seamless subscription management.
            </div>
          </div>
        )}
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: `1px solid ${T.borderSubtle}`,
            display: 'flex',
          }}
        >
          {updateButton}
        </div>
      </div>
    </SettingsSection>
  );
};
