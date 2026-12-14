/**
 * Guest RSVP form.
 *
 * The behaviour worth pinning is the wall that used to be here: a signed-out
 * visitor must be able to finish an RSVP with an email and nothing else, and
 * must never be able to submit an address the database function will reject.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { GuestRsvpForm } from './GuestRsvpForm';

const setup = (over: Partial<React.ComponentProps<typeof GuestRsvpForm>> = {}) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(<GuestRsvpForm onSubmit={onSubmit} onCancel={onCancel} submitting={false} {...over} />);
  return { onSubmit, onCancel };
};

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('GuestRsvpForm', () => {
  it('submits with an email alone, because that is all the database requires', () => {
    const { onSubmit } = setup();
    type(/email/i, 'ada@example.com');
    fireEvent.click(screen.getByRole('button', { name: /count me in/i }));
    expect(onSubmit).toHaveBeenCalledWith({ email: 'ada@example.com', name: '', phone: '' });
  });

  it('passes name and phone when given', () => {
    const { onSubmit } = setup();
    type(/email/i, 'ada@example.com');
    type(/^name$/i, 'Ada Lovelace');
    type(/^phone$/i, '+1 555 123 4567');
    fireEvent.click(screen.getByRole('button', { name: /count me in/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      phone: '+1 555 123 4567',
    });
  });

  it('trims what it sends, so a trailing space cannot split one guest into two', () => {
    // The DB dedupes on lower(btrim(guest_email)); sending it untrimmed would
    // still dedupe, but the stored name would carry the whitespace.
    const { onSubmit } = setup();
    type(/email/i, '  ada@example.com  ');
    type(/^name$/i, '  Ada  ');
    fireEvent.click(screen.getByRole('button', { name: /count me in/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      email: 'ada@example.com',
      name: 'Ada',
      phone: '',
    });
  });

  it('will not submit an address the database function would reject', () => {
    const { onSubmit } = setup();
    type(/email/i, 'not-an-email');
    fireEvent.click(screen.getByRole('button', { name: /count me in/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('explains a bad address instead of only disabling the button', () => {
    setup();
    const email = screen.getByLabelText(/email/i);
    fireEvent.change(email, { target: { value: 'ada@' } });
    fireEvent.blur(email);
    expect(screen.getByText(/missing an @ or a domain/i)).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
  });

  it('says nothing about a field nobody has touched yet', () => {
    setup();
    expect(screen.queryByText(/missing an @ or a domain/i)).not.toBeInTheDocument();
  });

  it('cannot be double-submitted while a save is in flight', () => {
    const { onSubmit } = setup({ submitting: true });
    type(/email/i, 'ada@example.com');
    fireEvent.click(screen.getByRole('button', { name: /saving/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers signing in without requiring it', () => {
    const onSignIn = vi.fn();
    setup({ onSignIn });
    fireEvent.click(screen.getByRole('button', { name: /sign in instead/i }));
    expect(onSignIn).toHaveBeenCalled();
  });

  it('tells the visitor what their phone number will be used for', () => {
    setup();
    expect(screen.getByText(/only used for day-of updates/i)).toBeInTheDocument();
  });
});
