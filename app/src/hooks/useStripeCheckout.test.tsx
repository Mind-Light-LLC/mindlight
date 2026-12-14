import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// ── Mock dependencies ──────────────────────────────────────────────────────
vi.mock('../contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: { id: 'user-1', email: 'user-1@example.com' } })),
}));

vi.mock('../api/domains/financials', () => ({
  financialsApi: {
    createSubscriptionCheckout: vi.fn(),
  },
}));

vi.mock('../contexts/UserProfileContext', () => ({
  useProfile: vi.fn(() => ({ profile: { contact_email: 'profile@example.com' } })),
}));

import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { financialsApi } from '@api/domains/financials';
import { useStripeCheckout } from './useStripeCheckout';

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useStripeCheckout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 'user-1', email: 'user-1@example.com' } });
    useProfile.mockReturnValue({ profile: { contact_email: 'profile@example.com' } });

    // Mock window.location.href
    delete window.location;
    window.location = {
      href: '',
      origin: 'https://mindlight.studio',
    };

    // Mock window.dispatchEvent
    vi.spyOn(window, 'dispatchEvent').mockImplementation(() => {});
  });

  it('returns redirectToCheckout and isRedirecting', () => {
    const { result } = renderHook(() => useStripeCheckout('np-1'));

    expect(typeof result.current.redirectToCheckout).toBe('function');
    expect(result.current.isRedirecting).toBe(false);
  });

  it('redirects to /claim when user is not logged in', async () => {
    useAuth.mockReturnValue({ user: null });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout();
    });

    expect(window.location.href).toBe('/claim');
  });

  it('redirects to /claim when no nonprofitId', async () => {
    const { result } = renderHook(() => useStripeCheckout(null));

    await act(async () => {
      await result.current.redirectToCheckout();
    });

    expect(window.location.href).toBe('/claim');
    expect(window.dispatchEvent).toHaveBeenCalled(); // shows toast
  });

  it('creates checkout session with planTier + interval and redirects on success', async () => {
    financialsApi.createSubscriptionCheckout.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/session123' },
      error: null,
    });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout('pro', 'year');
    });

    expect(financialsApi.createSubscriptionCheckout).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      planTier: 'pro',
      interval: 'year',
      customerEmail: 'user-1@example.com', // Mocked user email
      returnUrl: 'https://mindlight.studio',
      successUrl: 'https://mindlight.studio/manage/np-1?checkout=success',
      cancelUrl: 'https://mindlight.studio/manage/np-1?checkout=canceled',
    });

    expect(window.location.href).toBe('https://checkout.stripe.com/session123');
  });

  it('supports pro_max checkout', async () => {
    financialsApi.createSubscriptionCheckout.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/max' },
      error: null,
    });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout('pro_max');
    });

    expect(financialsApi.createSubscriptionCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ planTier: 'pro_max', interval: 'month' }),
    );
  });

  it('shows error toast when checkout fails', async () => {
    financialsApi.createSubscriptionCheckout.mockResolvedValue({
      data: null,
      error: { message: 'Payment method required' },
    });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout();
    });

    expect(window.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'show-toast',
      }),
    );
    expect(result.current.isRedirecting).toBe(false);
  });

  it('shows error toast when no URL returned', async () => {
    financialsApi.createSubscriptionCheckout.mockResolvedValue({
      data: {},
      error: null,
    });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout();
    });

    expect(window.dispatchEvent).toHaveBeenCalled();
    expect(result.current.isRedirecting).toBe(false);
  });

  it('defaults to pro plan and monthly billing', async () => {
    financialsApi.createSubscriptionCheckout.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/x' },
      error: null,
    });

    const { result } = renderHook(() => useStripeCheckout('np-1'));

    await act(async () => {
      await result.current.redirectToCheckout();
    });

    expect(financialsApi.createSubscriptionCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ planTier: 'pro', interval: 'month' }),
    );
  });
});
