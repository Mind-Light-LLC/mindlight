import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockCreateTopupCheckout = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/financialsCheckout', () => ({
  financialsCheckoutApi: {
    createTopupCheckout: mockCreateTopupCheckout,
  },
}));

import { TopupPackCard } from './TopupPackCard';

describe('TopupPackCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders $20, $50, and $100 rollover packs and redirects admin to Stripe Checkout', async () => {
    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, origin: 'https://mindlight.studio', assign: assignSpy },
    });
    mockCreateTopupCheckout.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/c/pay/cs_live_topup20' },
      error: null,
    });

    render(<TopupPackCard nonprofitId="org-1" isAdmin={true} />);

    expect(screen.getByRole('button', { name: /add \$20 pack/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /add \$50 pack/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /add \$100 pack/i })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /add \$20 pack/i }));

    await waitFor(() =>
      expect(mockCreateTopupCheckout).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        packUsd: 20,
        returnUrl: 'https://mindlight.studio',
      }),
    );
    expect(assignSpy).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_live_topup20');
  });

  it('surfaces an accessible alert when top-up checkout creation fails', async () => {
    mockCreateTopupCheckout.mockResolvedValue({
      data: null,
      error: new Error('Stripe top-up price missing'),
    });

    render(<TopupPackCard nonprofitId="org-1" isAdmin={true} />);
    fireEvent.click(screen.getByRole('button', { name: /add \$100 pack/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Stripe top-up price missing');
  });

  it('disables pack purchase buttons for non-admins', () => {
    render(<TopupPackCard nonprofitId="org-1" isAdmin={false} />);

    expect(screen.getByRole('button', { name: /add \$20 pack/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /add \$50 pack/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /add \$100 pack/i })).toBeDisabled();
  });
});
