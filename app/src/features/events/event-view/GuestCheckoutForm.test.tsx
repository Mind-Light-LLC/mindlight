/**
 * The guest checkout preset.
 *
 * The wall it replaces was cosmetic: `ticket-checkout` never had an auth guard,
 * so an unauthenticated checkout was already reachable and the UI was the only
 * thing claiming otherwise. What matters now is that the form asks for the one
 * field the ticket actually needs and does not ask for one it does not.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { GuestCheckoutForm } from './GuestRsvpForm';

const setup = (over = {}) => {
  const onSubmit = vi.fn();
  render(<GuestCheckoutForm onSubmit={onSubmit} onCancel={vi.fn()} submitting={false} {...over} />);
  return { onSubmit };
};

describe('GuestCheckoutForm', () => {
  it('says where the ticket is going, because a typo here loses it', () => {
    setup();
    expect(screen.getByText(/where should we send the ticket/i)).toBeInTheDocument();
  });

  it('does not ask for a phone number the ticket flow never uses', () => {
    setup();
    expect(screen.queryByLabelText(/^phone$/i)).not.toBeInTheDocument();
  });

  it('starts checkout on an email alone', () => {
    const { onSubmit } = setup();
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue to payment/i }));
    expect(onSubmit).toHaveBeenCalledWith({ email: 'ada@example.com', name: '', phone: '' });
  });

  it('refuses an address Stripe would bounce the receipt from', () => {
    const { onSubmit } = setup();
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@' } });
    fireEvent.click(screen.getByRole('button', { name: /continue to payment/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('tells the buyer payment comes next, so the button is not a surprise', () => {
    setup();
    expect(screen.getByText(/payment is on the next screen/i)).toBeInTheDocument();
  });
});
