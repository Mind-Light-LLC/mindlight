import { useState, useCallback } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { financialsApi } from '@api/domains/financials';
import { trackEvent } from '@lib/monitoring';

/**
 * useStripeCheckout
 *
 * Reusable hook that creates a Stripe Checkout session and redirects the user
 * directly to the Stripe-hosted checkout page. Used by all "Upgrade" buttons
 * across the app.
 *
 * The backend `subscription-checkout` action resolves the Stripe price
 * server-side from planTier + interval (via price lookup keys), so no price
 * id ever comes from the client.
 *
 * @param {string} nonprofitId - The nonprofit's UUID
 * @returns {{ redirectToCheckout, isRedirecting, openBillingPortal }}
 */
export function useStripeCheckout(nonprofitId) {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const redirectToCheckout = useCallback(
    async (planType = 'pro', interval = 'month') => {
      // If user isn't logged in, send them to join
      if (!user) {
        window.location.href = '/claim';
        return;
      }

      // If there's no nonprofit associated, send them to join to claim one
      if (!nonprofitId) {
        window.dispatchEvent(
          new CustomEvent('show-toast', {
            detail: { message: 'Please connect or register an organization first.', type: 'info' },
          }),
        );
        window.location.href = '/claim';
        return;
      }

      setIsRedirecting(true);

      try {
        const { data, error } = await financialsApi.createSubscriptionCheckout({
          nonprofitId,
          planTier: planType,
          interval,
          customerEmail: user?.email || profile?.contact_email || undefined,
          returnUrl: window.location.origin,
          successUrl: `${window.location.origin}/manage/${nonprofitId}?checkout=success`,
          cancelUrl: `${window.location.origin}/manage/${nonprofitId}?checkout=canceled`,
        });

        trackEvent('billing_checkout_initiated', {
          plan_type: planType,
          billing_interval: interval,
          nonprofit_id: nonprofitId,
        });

        if (error) throw new Error(error.message || 'Failed to create checkout session');
        if (data?.error) throw new Error(data.error);
        if (!data?.url) throw new Error('No checkout URL returned');

        // Redirect to Stripe Checkout
        window.location.href = data.url;
      } catch (err) {
        console.error('Stripe checkout error:', err);
        window.dispatchEvent(
          new CustomEvent('show-toast', {
            detail: {
              message: `Checkout failed: ${err.message}`,
              type: 'error',
            },
          }),
        );
        setIsRedirecting(false);
      }
    },
    [user, nonprofitId, profile?.contact_email],
  );

  /**
   * Open the Stripe Customer Portal for subscription management
   * (cancel, change plan, view invoices, update payment method)
   */
  const openBillingPortal = useCallback(async () => {
    if (!nonprofitId) return;
    setIsRedirecting(true);

    try {
      const { data, error } = await financialsApi.manageSubscription({
        nonprofitId,
        returnUrl: `${window.location.origin}/billing`,
      });

      trackEvent('billing_portal_opened', { nonprofit_id: nonprofitId });

      if (error) throw new Error(error.message || 'Failed to open billing portal');
      if (!data?.url) throw new Error('No portal URL returned');

      window.location.href = data.url;
    } catch (err) {
      console.error('Billing portal error:', err);
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: {
            message: `Could not open billing portal: ${err.message}`,
            type: 'error',
          },
        }),
      );
      setIsRedirecting(false);
    }
  }, [nonprofitId]);

  return { redirectToCheckout, openBillingPortal, isRedirecting };
}

export default useStripeCheckout;
