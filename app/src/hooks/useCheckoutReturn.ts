import { useEffect, useRef, useState } from 'react';
import { financialsCheckoutApi } from '@api/domains/financialsCheckout';
import { isTestNonprofit } from '@data/dev_test_nonprofit';
import { trackEvent } from '@lib/monitoring';

/**
 * Return from Stripe Checkout after a plan upgrade or usage pack top-up.
 *
 * Stripe sends the admin to `/dashboard?upgraded=true&session_id=cs_...` for
 * subscriptions or `/dashboard?topup=true&session_id=cs_...` for one-time
 * rollover Phil usage packs. This hook asks the server to confirm the session
 * with Stripe (which writes the plan or credits the rollover pack), refreshes
 * the org so the plan, the menu, and the limits all read the updated state,
 * and announces the result in a toast. It strips the params first so a reload
 * does not repeat it.
 */

export type CheckoutReturn =
  | { kind: 'confirm'; sessionId: string }
  | { kind: 'confirm_topup'; sessionId: string }
  | { kind: 'unverified' }
  | null;

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{8,240}$/;
const RETURN_PARAMS = ['upgraded', 'topup', 'session_id', 'checkout'];

/** Plan names as the Billing plan cards show them. */
const PLAN_NAME: Record<string, string> = {
  plus: 'Mind Light Plus',
  pro: 'Mind Light Pro',
  pro_max: 'Mind Light Pro Max',
  enterprise: 'Enterprise',
};

const STILL_CONFIRMING =
  'Payment received. We are still confirming your upgrade with Stripe, so refresh in a minute to see your new plan.';

const STILL_CONFIRMING_TOPUP =
  'Payment received. We are still confirming your Phil usage pack with Stripe, so refresh in a minute to see your updated capacity.';

/** What the current URL says about a checkout return. Pure. */
export function readCheckoutReturn(search: string): CheckoutReturn {
  const params = new URLSearchParams(search);
  const upgraded = params.get('upgraded') === 'true';
  const topup = params.get('topup') === 'true';
  const sessionId = params.get('session_id') ?? '';
  if (topup && SESSION_ID.test(sessionId)) return { kind: 'confirm_topup', sessionId };
  if (upgraded && SESSION_ID.test(sessionId)) return { kind: 'confirm', sessionId };
  if (upgraded || topup || params.get('checkout') === 'success') return { kind: 'unverified' };
  return null;
}

/** The same URL with the checkout-return params removed. Pure. */
export function stripCheckoutParams(href: string): string {
  const url = new URL(href);
  for (const key of RETURN_PARAMS) url.searchParams.delete(key);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function planName(planTier: string): string {
  return PLAN_NAME[planTier] ?? 'your new plan';
}

export type Notifier = {
  success: (message: string) => unknown;
  info: (message: string) => unknown;
};

type ConfirmData = { confirmed?: boolean; planTier?: string } | null;
type ConfirmTopupData = {
  confirmed?: boolean;
  packUsd?: number;
  tokensGranted?: number;
} | null;

/**
 * Where a return from Checkout stands, published on WorkspaceContext as
 * `planCheckout` so any surface (Settings > Billing, the menu, Phil) can show
 * it. `unconfirmed` means paid-for-all-we-know but not proven: never show the
 * new plan as active on it.
 */
export type PlanCheckoutStatus =
  | { state: 'idle' }
  | { state: 'confirming' }
  | { state: 'confirmed'; planTier: string; planName: string }
  | { state: 'topup_confirmed'; packUsd: number; tokensGranted: number }
  | { state: 'unconfirmed' };

const IDLE: PlanCheckoutStatus = { state: 'idle' };

export function useCheckoutReturn(
  nonprofitId: string | null | undefined,
  onConfirmed: () => unknown,
  notify?: Notifier | null,
): PlanCheckoutStatus {
  const [status, setStatus] = useState<PlanCheckoutStatus>(IDLE);
  const handledFor = useRef<string | null>(null);
  const onConfirmedRef = useRef(onConfirmed);
  const notifyRef = useRef(notify);
  onConfirmedRef.current = onConfirmed;
  notifyRef.current = notify;

  useEffect(() => {
    if (!nonprofitId || handledFor.current === nonprofitId) return;
    const found = readCheckoutReturn(window.location.search);
    if (!found) return;
    handledFor.current = nonprofitId;
    window.history.replaceState(
      window.history.state,
      '',
      stripCheckoutParams(window.location.href),
    );

    if (found.kind === 'unverified') {
      onConfirmedRef.current();
      setStatus({ state: 'unconfirmed' });
      notifyRef.current?.info(STILL_CONFIRMING);
      return;
    }

    setStatus({ state: 'confirming' });

    if (found.kind === 'confirm_topup') {
      void (async () => {
        const { data, error } = await financialsCheckoutApi.confirmTopupCheckout({
          nonprofitId,
          sessionId: found.sessionId,
        });
        const result = data as ConfirmTopupData;
        onConfirmedRef.current();
        if (error || !result?.confirmed || !result.packUsd) {
          setStatus({ state: 'unconfirmed' });
          notifyRef.current?.info(STILL_CONFIRMING_TOPUP);
          return;
        }
        trackEvent('billing_topup_completed', {
          nonprofit_id: nonprofitId,
          pack_usd: result.packUsd,
          tokens_granted: result.tokensGranted ?? 0,
          is_demo: isTestNonprofit(nonprofitId),
        });
        setStatus({
          state: 'topup_confirmed',
          packUsd: result.packUsd,
          tokensGranted: result.tokensGranted ?? 0,
        });
        notifyRef.current?.success(`Added $${result.packUsd} Phil usage pack to your workspace.`);
      })();
      return;
    }

    void (async () => {
      const { data, error } = await financialsCheckoutApi.confirmSubscriptionCheckout({
        nonprofitId,
        sessionId: found.sessionId,
      });
      const result = data as ConfirmData;
      onConfirmedRef.current();
      if (error || !result?.confirmed || !result.planTier) {
        setStatus({ state: 'unconfirmed' });
        notifyRef.current?.info(STILL_CONFIRMING);
        return;
      }
      const name = planName(result.planTier);
      trackEvent('billing_subscription_completed', {
        nonprofit_id: nonprofitId,
        plan_type: result.planTier,
        is_demo: isTestNonprofit(nonprofitId),
      });
      setStatus({ state: 'confirmed', planTier: result.planTier, planName: name });
      notifyRef.current?.success(`Upgrade confirmed. You are now on ${name}.`);
    })();
  }, [nonprofitId]);

  return status;
}
