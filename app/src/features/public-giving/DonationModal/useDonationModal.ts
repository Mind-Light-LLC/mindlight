import { useState, useEffect } from 'react';
import { financialsApi, track } from '@api';
import type { GivingInterval } from '@api/domains/publicGiving';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { calculateFee } from './constants';
import { finishQuickDonationAuth } from './confirmQuickDonation';

interface SavedCard {
  id: string;
  brand?: string;
  last4?: string;
  expMonth?: number | string;
  expYear?: number | string;
  isDefault?: boolean;
}

interface UseDonationModalArgs {
  isOpen: boolean;
  nonprofitName: string;
  nonprofitId?: string;
  defaultAmount: number;
  defaultClassification: string;
}

export const useDonationModal = ({
  isOpen,
  nonprofitName,
  nonprofitId,
  defaultAmount,
  defaultClassification,
}: UseDonationModalArgs) => {
  const [amount, setAmount] = useState(defaultAmount);
  const [processing, setProcessing] = useState(false);
  const [coverFee, setCoverFee] = useState(true);
  const [selectedClassification, setSelectedClassification] = useState(defaultClassification);
  const [frequency, setFrequency] = useState<GivingInterval>('once');

  // Sync state if props change when modal opens
  useEffect(() => {
    if (isOpen) {
      setAmount(defaultAmount);
      setSelectedClassification(defaultClassification);
      setFrequency('once');
    }
  }, [isOpen, defaultAmount, defaultClassification]);

  // One-click donation state
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [loadingCards, setLoadingCards] = useState(false);
  const [donationSuccess, setDonationSuccess] = useState(false);
  const [successAmount, setSuccessAmount] = useState(0);

  const { user } = useAuth();
  const { profile } = useProfile();

  const fee = calculateFee(amount);
  const totalWithFee = amount + fee;

  // Fetch saved cards when modal opens
  useEffect(() => {
    if (!isOpen || !user || !profile?.stripe_customer_id) {
      setSavedCards([]);
      setSelectedCard(null);
      return;
    }
    const loadCards = async () => {
      setLoadingCards(true);
      try {
        const { data } = await financialsApi.getPaymentMethods(String(profile.stripe_customer_id));
        const cards = data || [];
        setSavedCards(cards);
        // Auto-select the default (or first) card
        const defaultCard = cards.find((c) => c.isDefault) || cards[0];
        if (defaultCard) setSelectedCard(defaultCard.id);
      } catch (err) {
        console.error('Failed to load saved cards:', err);
      } finally {
        setLoadingCards(false);
      }
    };
    loadCards();
  }, [isOpen, user, profile?.stripe_customer_id]);

  // Reset success state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setDonationSuccess(false);
      setSuccessAmount(0);
    }
  }, [isOpen]);

  // Portfolio giving (one charge split across several orgs) was removed on
  // 2026-10-08: it sent `ids.join(',')` as a single nonprofit id, which no
  // server path accepts, and no caller ever passed candidates. It returns as
  // per-org checkout when it is built for real.
  /**
   * A recurring selection can only be fulfilled by the Checkout redirect, which
   * the Edge builds in `mode: 'subscription'`. The other two paths in this modal
   * are one-time by construction: the saved-card path charges a PaymentIntent
   * and the wallet path confirms one. Neither can open a subscription, so both
   * are withdrawn from the UI while this is true rather than silently charging
   * a donor once when they asked for every month.
   */
  const isRecurring = frequency !== 'once';
  const finalName = nonprofitName;
  const finalNonprofitId = nonprofitId;
  const hasSavedCards = savedCards.length > 0 && selectedCard;
  const finalAmount = coverFee ? totalWithFee : amount;
  const customerId = profile?.stripe_customer_id ? String(profile.stripe_customer_id) : null;
  const donorName = (profile?.full_name as string | undefined) || undefined;
  const donorEmail = user?.email || undefined;
  const donorProfileId = user?.id || undefined;

  const announcePaymentError = (message: string) =>
    window.dispatchEvent(new CustomEvent('show-toast', { detail: { message, type: 'error' } }));

  const markSuccess = (method: string) => {
    track('donation_success', { nonprofit_id: finalNonprofitId, amount: finalAmount, method });
    setDonationSuccess(true);
    setSuccessAmount(finalAmount);
  };

  // ── One-Click Donation (saved card) ──────────────────────────────
  const handleQuickDonate = async () => {
    if (!selectedCard || !customerId || !finalNonprofitId) return;
    // Saved cards charge once. A recurring gift has to open a subscription, so
    // hand off rather than quietly downgrading the donor's choice.
    if (isRecurring) {
      await handleCheckout();
      return;
    }
    setProcessing(true);
    try {
      track('donation_attempt', {
        nonprofit_id: finalNonprofitId,
        profile_id: user?.id ?? null,
        amount: finalAmount,
        fund_classification: selectedClassification,
        method: 'one_click',
      });

      // The edge requires customerId (it proves the caller owns the card) and
      // reads donor fields at the top level. The modal sent neither before
      // 2026-10-08, so every one-click gift was refused.
      const { data, error: backendError } = await financialsApi.createQuickDonation({
        amount: finalAmount,
        paymentMethodId: selectedCard,
        customerId,
        nonprofitId: finalNonprofitId,
        donorName,
        donorEmail,
        donorProfileId,
        metadata: { fundClassification: selectedClassification },
      });

      if (backendError) throw new Error(backendError.message);

      if (data?.requiresAction) {
        // 3D Secure: the bank's challenge runs in the page, on the SAME intent.
        const outcome = await finishQuickDonationAuth(data.clientSecret as string | null);
        if (outcome.kind === 'succeeded') markSuccess('one_click');
        else announcePaymentError(outcome.message);
        return;
      }

      if (data?.success) {
        markSuccess('one_click');
      } else {
        announcePaymentError('Your card was not charged. Please try another card.');
      }
    } catch (err) {
      announcePaymentError((err as Error).message || 'Payment failed');
    } finally {
      setProcessing(false);
    }
  };

  // ── Checkout Redirect (no saved card) ────────────────────────────
  const handleCheckout = async () => {
    setProcessing(true);
    try {
      track('donation_attempt', {
        nonprofit_id: finalNonprofitId,
        profile_id: user?.id ?? null,
        amount: finalAmount,
        fund_classification: selectedClassification,
        method: 'checkout',
        interval: frequency,
      });

      const { data, error: backendError } = await financialsApi.createDonationCheckout({
        amount: finalAmount,
        nonprofitId: finalNonprofitId || 'mind-light-platform',
        nonprofitName: finalName,
        // Validated Edge-side by `isDonationInterval`; anything else is rejected
        // there rather than silently falling back to a one-time charge.
        interval: frequency,
        successUrl: window.location.href,
        cancelUrl: window.location.href,
        donorEmail,
        donorName,
        donorProfileId,
        metadata: {
          donor_id: donorProfileId,
          fundClassification: selectedClassification,
        },
      });

      if (backendError) throw new Error(backendError.message);
      if (!data?.url) throw new Error('No checkout URL returned');

      window.location.href = data.url;
    } catch (err) {
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: { message: (err as Error).message || 'Connection Error', type: 'error' },
        }),
      );
      setProcessing(false);
    }
  };

  // ── Wallet (Express Checkout Element) callbacks ───────────────────
  const handleWalletSuccess = (amt: number) => {
    track('donation_success', {
      nonprofit_id: finalNonprofitId,
      amount: amt,
      method: 'wallet',
    });
    setDonationSuccess(true);
    setSuccessAmount(amt);
  };

  const handleWalletError = (message: string) => {
    window.dispatchEvent(new CustomEvent('show-toast', { detail: { message, type: 'error' } }));
  };

  return {
    amount,
    setAmount,
    processing,
    donorId: user?.id ?? null,
    donorDisplayName: (profile?.full_name as string | undefined) || null,
    donorEmail: user?.email ?? null,
    handleWalletSuccess,
    handleWalletError,
    coverFee,
    setCoverFee,
    selectedClassification,
    setSelectedClassification,
    frequency,
    setFrequency,
    isRecurring,
    savedCards,
    selectedCard,
    setSelectedCard,
    loadingCards,
    donationSuccess,
    successAmount,
    fee,
    finalName,
    hasSavedCards,
    finalAmount,
    handleQuickDonate,
    handleCheckout,
  };
};
