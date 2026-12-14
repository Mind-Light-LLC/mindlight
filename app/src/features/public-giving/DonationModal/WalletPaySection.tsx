import React, { useState } from 'react';
import { Elements, ExpressCheckoutElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { financialsApi } from '@api';
import { getStripePromise } from '@lib/stripeClient';

export interface WalletPaySectionProps {
  /** Single-org gifts only; the wallet flow cannot split across orgs. */
  nonprofitId?: string | null;
  /** Total to charge in dollars (fee included when the donor covers it). */
  amountDollars: number;
  donorId?: string | null;
  donorName?: string | null;
  donorEmail?: string | null;
  fundClassification: string;
  disabled: boolean;
  onSuccess: (amountDollars: number) => void;
  onError: (message: string) => void;
}

/**
 * Apple Pay / Google Pay / Link inside the DonationModal via Stripe's Express
 * Checkout Element (deferred intent: the PaymentIntent is only created when
 * the donor confirms in the wallet sheet). The server's `payment-intent`
 * action owns the eligibility gate, zero platform fee, and Connect routing;
 * the webhook records the settled gift. The element renders nothing when the
 * device has no wallet available, so the section disappears rather than
 * showing a dead button.
 */
export default function WalletPaySection(props: WalletPaySectionProps) {
  const { nonprofitId, amountDollars } = props;
  const stripePromise = getStripePromise();
  const cents = Math.round(amountDollars * 100);

  if (!stripePromise || !nonprofitId || !Number.isFinite(cents) || cents < 100) {
    return null;
  }

  return (
    <Elements
      key={cents}
      stripe={stripePromise}
      options={{ mode: 'payment', amount: cents, currency: 'usd' }}
    >
      <WalletButtons {...props} />
    </Elements>
  );
}

function WalletButtons({
  nonprofitId,
  amountDollars,
  donorId,
  donorName,
  donorEmail,
  fundClassification,
  disabled,
  onSuccess,
  onError,
}: WalletPaySectionProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [walletAvailable, setWalletAvailable] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const handleConfirm = async () => {
    if (!stripe || !elements || disabled || confirming) return;
    setConfirming(true);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) throw new Error(submitError.message || 'Wallet payment was cancelled.');

      const { data, error } = await financialsApi.createPaymentIntent({
        nonprofitId,
        amount: amountDollars,
        metadata: {
          donor_id: donorId || undefined,
          donorName: donorName || undefined,
          donor_email: donorEmail || undefined,
          fundClassification,
        },
      });
      if (error) throw new Error(error.message || 'Could not start the payment.');
      const clientSecret = (data as { clientSecret?: string } | null)?.clientSecret;
      if (!clientSecret) throw new Error('Could not start the payment.');

      const { error: confirmError, paymentIntent } = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: { return_url: window.location.href },
        redirect: 'if_required',
      });
      if (confirmError) throw new Error(confirmError.message || 'Payment failed.');
      if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') {
        onSuccess(amountDollars);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Payment failed.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div style={{ marginBottom: walletAvailable ? '0.85rem' : 0 }}>
      {walletAvailable ? (
        <div
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            letterSpacing: '0.08em',
            color: '#8b6c2f',
            margin: '0 0 0.4rem',
            textTransform: 'uppercase',
          }}
        >
          Express
        </div>
      ) : null}
      <ExpressCheckoutElement
        onReady={(event) => setWalletAvailable(Boolean(event.availablePaymentMethods))}
        onConfirm={handleConfirm}
        options={{ buttonHeight: 44 }}
      />
    </div>
  );
}
