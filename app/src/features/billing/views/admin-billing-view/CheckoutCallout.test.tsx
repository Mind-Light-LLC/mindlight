import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CheckoutCallout from './CheckoutCallout';

describe('CheckoutCallout', () => {
  it('returns nothing when no payment methods exist', () => {
    const { container } = render(
      <CheckoutCallout
        paymentMethods={[]}
        isAdmin
        currentPlan="plus"
        isRedirecting={false}
        openBillingPortal={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('shows Manage Subscription button for paid admins and triggers openBillingPortal', async () => {
    const openBillingPortal = vi.fn();
    const user = userEvent.setup();

    render(
      <CheckoutCallout
        paymentMethods={[{ id: 'pm_1', brand: 'visa', last4: '4242' }]}
        isAdmin
        currentPlan="plus"
        isRedirecting={false}
        openBillingPortal={openBillingPortal}
      />,
    );

    expect(screen.getByText('Instant Checkout Enabled')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /manage subscription/i });
    await user.click(btn);
    expect(openBillingPortal).toHaveBeenCalledTimes(1);
  });

  it('hides Manage Subscription on free plan or for non-admins and disables while redirecting', () => {
    const { rerender } = render(
      <CheckoutCallout
        paymentMethods={[{ id: 'pm_1', brand: 'visa', last4: '4242' }]}
        isAdmin={false}
        currentPlan="pro"
        isRedirecting={false}
        openBillingPortal={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /manage subscription/i })).not.toBeInTheDocument();

    rerender(
      <CheckoutCallout
        paymentMethods={[{ id: 'pm_1', brand: 'visa', last4: '4242' }]}
        isAdmin
        currentPlan="pro"
        isRedirecting
        openBillingPortal={vi.fn()}
      />,
    );

    const redirectingBtn = screen.getByRole('button', { name: /opening/i });
    expect(redirectingBtn).toBeDisabled();
  });
});
