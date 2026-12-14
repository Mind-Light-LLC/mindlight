import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { CreditCard, Lock, Shield, X, Loader2, CheckCircle2 } from 'lucide-react';
import { financialsApi } from '@api';

/**
 * OrgCardSetupForm — In-page Stripe Elements card form for nonprofit billing.
 *
 * Flow:
 *   1. Calls `org-setup-intent` to get a SetupIntent clientSecret + Stripe customer ID
 *   2. User fills card fields (Stripe Elements — PCI compliant, card never touches our server)
 *   3. stripe.confirmCardSetup attaches the payment method to the Stripe customer
 *   4. The backend stores the Stripe customer ID on the nonprofit if not already set
 *   5. Card is now on file for future subscription billing, upgrades, etc.
 *
 * Access control: This form should ONLY render for admin roles.
 */
const OrgCardSetupForm = ({ nonprofitId, orgName, onSuccess, onCancel }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [step, setStep] = useState('idle'); // idle | loading | ready | processing | success | error
  const [clientSecret, setClientSecret] = useState(null);
  const [error, setError] = useState(null);
  const [cardBrand, setCardBrand] = useState(null);

  // 1. Get SetupIntent on mount
  useEffect(() => {
    let cancelled = false;
    async function init() {
      setStep('loading');
      setError(null);
      try {
        const { data, error: apiErr } = await financialsApi.createOrgSetupIntent({
          nonprofitId,
        });
        if (apiErr) throw new Error(apiErr.message || 'Failed to initialize card setup');
        if (data?.error) throw new Error(data.error);
        if (!cancelled) {
          setClientSecret(data.clientSecret);
          setStep('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setStep('error');
        }
      }
    }
    if (nonprofitId) init();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  // 2. Handle card submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements || !clientSecret) return;

    setStep('processing');
    setError(null);

    try {
      const cardElement = elements.getElement(CardNumberElement);
      const { error: confirmError, setupIntent } = await stripe.confirmCardSetup(clientSecret, {
        payment_method: {
          card: cardElement,
          billing_details: {
            name: orgName || undefined,
          },
        },
      });

      if (confirmError) {
        throw new Error(confirmError.message);
      }

      // 3. Notify backend to persist the new payment method reference
      await financialsApi.confirmOrgPaymentMethod({
        nonprofitId,
        paymentMethodId: setupIntent.payment_method,
      });

      setStep('success');
      setTimeout(() => {
        onSuccess?.({
          id: setupIntent.payment_method,
          brand: cardBrand,
          last4: '••••', // We'll get actual details on refresh
        });
      }, 1500);
    } catch (err) {
      setError(err.message);
      setStep('error');
    }
  };

  const elementOptions = {
    style: {
      base: {
        fontSize: '15px',
        color: '#1a1a1a',
        fontFamily: '"Manrope", sans-serif',
        fontWeight: '500',
        '::placeholder': { color: '#aaa' },
        letterSpacing: '0.5px',
      },
      invalid: { color: '#EF4444' },
    },
  };

  if (step === 'success') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        style={styles.successContainer}
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <CheckCircle2 size={48} color="#22C55E" strokeWidth={2.5} />
        </motion.div>
        <h3
          style={{
            fontSize: '1.1rem',
            fontWeight: '800',
            color: '#1a1a1a',
            margin: '1rem 0 0.25rem',
          }}
        >
          Card Saved Successfully
        </h3>
        <p style={{ fontSize: '0.8rem', color: '#888', margin: 0 }}>
          Your organization&apos;s payment method is securely stored with Stripe.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={styles.formContainer}
    >
      {/* Header */}
      <div style={styles.formHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={styles.headerIconWrap}>
            <CreditCard size={18} color="#D4AF37" />
          </div>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '800', color: '#1a1a1a', margin: 0 }}>
              Add Organization Card
            </h3>
            <p style={{ fontSize: '0.7rem', color: '#888', margin: '0.15rem 0 0' }}>
              Saved securely for billing &bull; Only visible to admins
            </p>
          </div>
        </div>
        <button onClick={onCancel} style={styles.closeBtn}>
          <X size={16} />
        </button>
      </div>

      {step === 'loading' && (
        <div style={styles.loadingWrap}>
          <Loader2 size={24} color="#D4AF37" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#888', fontSize: '0.8rem', marginTop: '0.75rem' }}>
            Initializing secure card setup...
          </p>
        </div>
      )}

      {(step === 'ready' || step === 'processing' || step === 'error') && (
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          {/* Card Number */}
          <div>
            <label style={styles.label}>Card Number</label>
            <div style={styles.elementWrap}>
              <CardNumberElement options={elementOptions} onChange={(e) => setCardBrand(e.brand)} />
            </div>
          </div>

          {/* Expiry + CVC Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={styles.label}>Expiration</label>
              <div style={styles.elementWrap}>
                <CardExpiryElement options={elementOptions} />
              </div>
            </div>
            <div>
              <label style={styles.label}>CVC</label>
              <div style={styles.elementWrap}>
                <CardCvcElement options={elementOptions} />
              </div>
            </div>
          </div>

          {/* Error */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              style={styles.errorBox}
            >
              {error}
            </motion.div>
          )}

          {/* Security Badge */}
          <div style={styles.securityRow}>
            <Shield size={12} color="#22C55E" />
            <span>
              Your card is encrypted end-to-end by Stripe. Mind Light never stores or sees your full
              card number.
            </span>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={onCancel} style={styles.cancelBtn}>
              Cancel
            </button>
            <motion.button
              type="submit"
              disabled={!stripe || step === 'processing'}
              whileHover={{ scale: step !== 'processing' ? 1.01 : 1 }}
              whileTap={{ scale: step !== 'processing' ? 0.99 : 1 }}
              style={{
                ...styles.submitBtn,
                opacity: step === 'processing' ? 0.7 : 1,
                cursor: step === 'processing' ? 'not-allowed' : 'pointer',
              }}
            >
              {step === 'processing' ? (
                <>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  Saving Card...
                </>
              ) : (
                <>
                  <Lock size={13} />
                  Save Card Securely
                </>
              )}
            </motion.button>
          </div>
        </form>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </motion.div>
  );
};

const styles: {
  formContainer: React.CSSProperties;
  formHeader: React.CSSProperties;
  headerIconWrap: React.CSSProperties;
  closeBtn: React.CSSProperties;
  label: React.CSSProperties;
  elementWrap: React.CSSProperties;
  errorBox: React.CSSProperties;
  securityRow: React.CSSProperties;
  cancelBtn: React.CSSProperties;
  submitBtn: React.CSSProperties;
  loadingWrap: React.CSSProperties;
  successContainer: React.CSSProperties;
} = {
  formContainer: {
    background: '#fff',
    border: '1px solid rgba(0,0,0,0.08)',
    borderRadius: '20px',
    padding: '1.75rem',
    boxShadow: '0 8px 40px rgba(0,0,0,0.06)',
  },
  formHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '1.5rem',
    paddingBottom: '1rem',
    borderBottom: '1px solid rgba(0,0,0,0.05)',
  },
  headerIconWrap: {
    width: '40px',
    height: '40px',
    borderRadius: '12px',
    background: 'linear-gradient(135deg, rgba(212,175,55,0.12), rgba(212,175,55,0.04))',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#999',
    cursor: 'pointer',
    padding: '0.25rem',
    borderRadius: '6px',
    transition: 'color 0.15s',
  },
  label: {
    display: 'block',
    fontSize: '0.65rem',
    fontWeight: '700',
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginBottom: '0.4rem',
    fontFamily: '"Manrope", sans-serif',
  },
  elementWrap: {
    padding: '0.85rem 1rem',
    background: 'rgba(0,0,0,0.015)',
    border: '1.5px solid rgba(0,0,0,0.08)',
    borderRadius: '12px',
    transition: 'border-color 0.2s, box-shadow 0.2s',
  },
  errorBox: {
    fontSize: '0.8rem',
    color: '#EF4444',
    padding: '0.75rem 1rem',
    background: 'rgba(239,68,68,0.06)',
    borderRadius: '10px',
    border: '1px solid rgba(239,68,68,0.15)',
    fontWeight: '600',
  },
  securityRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    fontSize: '0.65rem',
    color: '#888',
    fontWeight: '500',
  },
  cancelBtn: {
    flex: 1,
    padding: '0.85rem',
    background: 'transparent',
    border: '1.5px solid rgba(0,0,0,0.08)',
    borderRadius: '12px',
    color: '#888',
    fontWeight: '700',
    fontSize: '0.8rem',
    cursor: 'pointer',
    fontFamily: '"Manrope", sans-serif',
    transition: 'border-color 0.15s',
  },
  submitBtn: {
    flex: 2,
    padding: '0.85rem',
    background: 'linear-gradient(135deg, #1a1a1a, #333)',
    border: 'none',
    borderRadius: '12px',
    color: '#fff',
    fontWeight: '700',
    fontSize: '0.8rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    fontFamily: '"Manrope", sans-serif',
    boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
  },
  loadingWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '2rem',
  },
  successContainer: {
    background: '#fff',
    border: '1px solid rgba(34,197,94,0.15)',
    borderRadius: '20px',
    padding: '2.5rem 1.5rem',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
};

export default OrgCardSetupForm;
