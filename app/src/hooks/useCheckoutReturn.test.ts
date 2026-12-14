import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const confirmSubscriptionCheckout = vi.hoisted(() => vi.fn());
const confirmTopupCheckout = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/financialsCheckout', () => ({
  financialsCheckoutApi: { confirmSubscriptionCheckout, confirmTopupCheckout },
}));
vi.mock('@data/dev_test_nonprofit', () => ({ isTestNonprofit: () => false }));
const trackEvent = vi.hoisted(() => vi.fn());
vi.mock('@lib/monitoring', () => ({ trackEvent }));

import { readCheckoutReturn, stripCheckoutParams, useCheckoutReturn } from './useCheckoutReturn';

const SESSION = 'cs_test_a1B2c3D4e5F6g7H8';

describe('readCheckoutReturn', () => {
  it('asks for confirmation when Stripe sent a real session id', () => {
    expect(readCheckoutReturn(`?upgraded=true&session_id=${SESSION}`)).toEqual({
      kind: 'confirm',
      sessionId: SESSION,
    });
    expect(readCheckoutReturn(`?topup=true&session_id=${SESSION}`)).toEqual({
      kind: 'confirm_topup',
      sessionId: SESSION,
    });
  });

  it('treats a return with no usable session id as unverified', () => {
    expect(readCheckoutReturn('?upgraded=true')).toEqual({ kind: 'unverified' });
    expect(readCheckoutReturn('?topup=true')).toEqual({ kind: 'unverified' });
    // Stripe left the template unreplaced, or the id was tampered with.
    expect(readCheckoutReturn('?upgraded=true&session_id={CHECKOUT_SESSION_ID}')).toEqual({
      kind: 'unverified',
    });
    expect(readCheckoutReturn('?checkout=success')).toEqual({ kind: 'unverified' });
  });

  it('ignores ordinary dashboard URLs and canceled checkouts', () => {
    expect(readCheckoutReturn('')).toBeNull();
    expect(readCheckoutReturn('?tab=settings')).toBeNull();
    expect(readCheckoutReturn('?checkout=canceled')).toBeNull();
    expect(readCheckoutReturn(`?session_id=${SESSION}`)).toBeNull();
  });
});

describe('stripCheckoutParams', () => {
  it('drops only the checkout-return params', () => {
    expect(
      stripCheckoutParams(
        `https://mindlight.studio/dashboard?tab=home&upgraded=true&session_id=${SESSION}#x`,
      ),
    ).toBe('/dashboard?tab=home#x');
    expect(
      stripCheckoutParams(
        `https://mindlight.studio/dashboard?tab=settings&topup=true&session_id=${SESSION}`,
      ),
    ).toBe('/dashboard?tab=settings');
  });
});

describe('useCheckoutReturn', () => {
  const notify = { success: vi.fn(), info: vi.fn() };
  const onConfirmed = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('confirms subscription with the server, refreshes the org, and names the plan', async () => {
    window.history.replaceState(null, '', `/dashboard?upgraded=true&session_id=${SESSION}`);
    confirmSubscriptionCheckout.mockResolvedValue({
      data: { confirmed: true, planTier: 'pro' },
      error: null,
    });

    renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));

    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith(
        'Upgrade confirmed. You are now on Mind Light Pro.',
      ),
    );
    expect(confirmSubscriptionCheckout).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      sessionId: SESSION,
    });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith('billing_subscription_completed', {
      nonprofit_id: 'org-1',
      plan_type: 'pro',
      is_demo: false,
    });
    expect(window.location.search).toBe('');
  });

  it('confirms a rollover top-up pack with the server, refreshes the org, and toasts the pack amount', async () => {
    window.history.replaceState(
      null,
      '',
      `/dashboard?tab=settings&topup=true&session_id=${SESSION}`,
    );
    confirmTopupCheckout.mockResolvedValue({
      data: { confirmed: true, packUsd: 50, tokensGranted: 7_500_000 },
      error: null,
    });

    const { result } = renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));

    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith('Added $50 Phil usage pack to your workspace.'),
    );
    expect(confirmTopupCheckout).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      sessionId: SESSION,
    });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith('billing_topup_completed', {
      nonprofit_id: 'org-1',
      pack_usd: 50,
      tokens_granted: 7_500_000,
      is_demo: false,
    });
    expect(result.current).toEqual({
      state: 'topup_confirmed',
      packUsd: 50,
      tokensGranted: 7_500_000,
    });
    expect(window.location.search).toBe('?tab=settings');
  });

  it('says it is still confirming when a top-up session cannot be confirmed yet', async () => {
    window.history.replaceState(null, '', `/dashboard?topup=true&session_id=${SESSION}`);
    confirmTopupCheckout.mockResolvedValue({
      data: { confirmed: false, reason: 'not_paid' },
      error: null,
    });

    renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));

    await waitFor(() =>
      expect(notify.info).toHaveBeenCalledWith(expect.stringContaining('still confirming')),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(trackEvent).not.toHaveBeenCalled();
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it('says it is still confirming, never "upgraded", when the server cannot confirm', async () => {
    window.history.replaceState(null, '', `/dashboard?upgraded=true&session_id=${SESSION}`);
    confirmSubscriptionCheckout.mockResolvedValue({
      data: { confirmed: false, reason: 'not_paid' },
      error: null,
    });

    renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));

    await waitFor(() =>
      expect(notify.info).toHaveBeenCalledWith(expect.stringContaining('still confirming')),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(trackEvent).not.toHaveBeenCalled();
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it('handles a request error the same honest way', async () => {
    window.history.replaceState(null, '', `/dashboard?upgraded=true&session_id=${SESSION}`);
    confirmSubscriptionCheckout.mockResolvedValue({ data: null, error: new Error('down') });

    renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));

    await waitFor(() => expect(notify.info).toHaveBeenCalled());
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('does nothing until the org is known, and runs once per org', async () => {
    window.history.replaceState(null, '', `/dashboard?upgraded=true&session_id=${SESSION}`);
    confirmSubscriptionCheckout.mockResolvedValue({
      data: { confirmed: true, planTier: 'plus' },
      error: null,
    });

    const { rerender } = renderHook(({ id }) => useCheckoutReturn(id, onConfirmed, notify), {
      initialProps: { id: undefined as string | undefined },
    });
    expect(confirmSubscriptionCheckout).not.toHaveBeenCalled();

    rerender({ id: 'org-1' });
    rerender({ id: 'org-1' });
    await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(1));
    expect(confirmSubscriptionCheckout).toHaveBeenCalledTimes(1);
  });

  it('leaves an ordinary dashboard visit alone', () => {
    window.history.replaceState(null, '', '/dashboard?tab=home');
    renderHook(() => useCheckoutReturn('org-1', onConfirmed, notify));
    expect(confirmSubscriptionCheckout).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(window.location.search).toBe('?tab=home');
  });
});
