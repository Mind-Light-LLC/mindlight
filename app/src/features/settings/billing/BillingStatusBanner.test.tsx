import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BillingStatusBanner } from './BillingStatusBanner';

describe('BillingStatusBanner', () => {
  it('renders nothing for active or empty subscription statuses', () => {
    const onManage = vi.fn();
    const { container, rerender } = render(
      <BillingStatusBanner
        subscriptionStatus="active"
        isAdmin={true}
        isRedirecting={false}
        onManage={onManage}
      />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <BillingStatusBanner
        subscriptionStatus={null}
        isAdmin={true}
        isRedirecting={false}
        onManage={onManage}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('shows accessible past_due warning with admin Stripe portal button', () => {
    const onManage = vi.fn();
    render(
      <BillingStatusBanner
        subscriptionStatus="past_due"
        isAdmin={true}
        isRedirecting={false}
        onManage={onManage}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/recent subscription payment failed/i);
    expect(alert).toHaveTextContent(/remains active during this grace window/i);

    fireEvent.click(screen.getByRole('button', { name: /update payment method/i }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('shows unpaid pause notice and hides Stripe button for non-admins', () => {
    const onManage = vi.fn();
    render(
      <BillingStatusBanner
        subscriptionStatus="unpaid"
        isAdmin={false}
        isRedirecting={false}
        onManage={onManage}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/subscription paused after failed payment retries/i);
    expect(alert).toHaveTextContent(/running on Standard \(\$0\)/i);
    expect(screen.queryByRole('button', { name: /update payment method/i })).toBeNull();
    expect(screen.getByText(/ask a workspace admin to update billing/i)).toBeInTheDocument();
  });
});
