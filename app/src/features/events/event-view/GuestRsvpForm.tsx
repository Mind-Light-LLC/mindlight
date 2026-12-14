/**
 * Take a supporter's details without making them create an account.
 *
 * WHY THIS EXISTS. Both RSVP and ticket purchase used to open the auth modal
 * for anyone not signed in. For a gala invitation forwarded to a supporter's
 * phone, "create an account first" is where the funnel ends, and the organizer
 * never learns that person was coming.
 *
 * ONE FORM, TWO DOORS. RSVP and checkout ask the same three questions, so they
 * share this component and differ only in copy. `GuestRsvpForm` and
 * `GuestCheckoutForm` below are thin presets over it.
 *
 * Email is the only required field, because it is the one the database uses to
 * recognise a repeat submission. Name and phone are optional and asked for
 * plainly rather than starred, so nobody abandons over a phone number they did
 * not want to give. The phone note is deliberate: this number is what a
 * day-of-event text would reach, and people should know that before typing it.
 */
import React, { useState } from 'react';

import { EVENT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../theme/workspaceTokens';
export interface GuestDetailsFormProps {
  onSubmit: (guest: { email: string; name: string; phone: string }) => void;
  onCancel: () => void;
  submitting: boolean;
  /** Offered alongside, never instead: signing in is still the better path. */
  onSignIn?: () => void;
  heading?: string;
  subheading?: string;
  submitLabel?: string;
  busyLabel?: string;
  /** Why this number is being asked for. Differs between RSVP and a purchase. */
  phoneHint?: string;
  /** Hidden when the caller has no use for it (checkout does not need a phone). */
  showPhone?: boolean;
}

const field: React.CSSProperties = {
  width: '100%',
  background: T.bgSurface,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '10px',
  padding: '0.65rem 0.8rem',
  color: T.ink,
  fontSize: '0.92rem',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
};

/** Matches the check the database function applies, so the error arrives sooner. */
const looksLikeEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());

export function GuestDetailsForm({
  onSubmit,
  onCancel,
  submitting,
  onSignIn,
  heading = 'Let us know you are coming',
  subheading = 'No account needed.',
  submitLabel = 'Count me in',
  busyLabel = 'Saving…',
  phoneHint = 'Only used for day-of updates about this event.',
  showPhone = true,
}: GuestDetailsFormProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);

  const emailValid = looksLikeEmail(email);
  const showEmailError = touched && email.length > 0 && !emailValid;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!emailValid || submitting) return;
    onSubmit({ email: email.trim(), name: name.trim(), phone: phone.trim() });
  };

  return (
    <form
      onSubmit={submit}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        padding: '1rem',
        borderRadius: '14px',
        border: `1px solid ${T.borderSubtle}`,
        background: T.card,
      }}
    >
      <div>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: T.ink }}>{heading}</h3>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: T.muted }}>{subheading}</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <label
          htmlFor="guest-rsvp-email"
          style={{ fontSize: '0.72rem', fontWeight: 600, color: T.muted }}
        >
          Email
        </label>
        <input
          id="guest-rsvp-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="you@example.com"
          aria-invalid={showEmailError}
          aria-describedby={showEmailError ? 'guest-rsvp-email-error' : undefined}
          style={field}
          autoFocus
        />
        {showEmailError ? (
          <span
            id="guest-rsvp-email-error"
            style={{ fontSize: '0.74rem', color: 'var(--ml-color-danger)' }}
          >
            That address is missing an @ or a domain.
          </span>
        ) : null}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <label
          htmlFor="guest-rsvp-name"
          style={{ fontSize: '0.72rem', fontWeight: 600, color: T.muted }}
        >
          Name
        </label>
        <input
          id="guest-rsvp-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Optional"
          style={field}
        />
      </div>

      {/*
        The hint sits OUTSIDE the label and is attached with aria-describedby.
        Inside the label it becomes part of the field's accessible name, so a
        screen reader announces "Phone Only used for day-of updates about this
        event" as the name of the box rather than as guidance about it.
      */}
      {showPhone ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <label
            htmlFor="guest-rsvp-phone"
            style={{ fontSize: '0.72rem', fontWeight: 600, color: T.muted }}
          >
            Phone
          </label>
          <input
            id="guest-rsvp-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional"
            aria-describedby="guest-rsvp-phone-hint"
            style={field}
          />
          <span id="guest-rsvp-phone-hint" style={{ fontSize: '0.72rem', color: T.muted }}>
            {phoneHint}
          </span>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="submit"
          disabled={submitting || !emailValid}
          style={{
            padding: '0.6rem 1.2rem',
            borderRadius: '999px',
            border: 'none',
            fontSize: '0.9rem',
            fontWeight: 700,
            cursor: submitting || !emailValid ? 'not-allowed' : 'pointer',
            color: submitting || !emailValid ? T.muted : ON_ACCENT,
            background: submitting || !emailValid ? T.borderSubtle : T.accent,
          }}
        >
          {submitting ? busyLabel : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: '0.6rem 0.9rem',
            borderRadius: '999px',
            border: `1px solid ${T.borderSubtle}`,
            background: 'transparent',
            color: T.muted,
            fontSize: '0.86rem',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        {onSignIn ? (
          <button
            type="button"
            onClick={onSignIn}
            style={{
              background: 'transparent',
              border: 'none',
              color: T.accent,
              fontSize: '0.82rem',
              cursor: 'pointer',
              textDecoration: 'underline',
              padding: '0.6rem 0.2rem',
            }}
          >
            Sign in instead
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** RSVP preset: keeps the original copy and the original component name. */
export function GuestRsvpForm(props: Omit<GuestDetailsFormProps, 'heading' | 'submitLabel'>) {
  return <GuestDetailsForm {...props} />;
}

/**
 * Checkout preset.
 *
 * No phone: Stripe collects what it needs on the next screen, and asking for a
 * number the ticket flow never uses is a field that only loses buyers. The
 * email is where the ticket is sent, which the subheading says plainly because
 * a mistyped address here means a ticket nobody receives.
 */
export function GuestCheckoutForm(props: Omit<GuestDetailsFormProps, 'showPhone'>) {
  return (
    <GuestDetailsForm
      heading="Where should we send the ticket?"
      subheading="No account needed. Payment is on the next screen."
      submitLabel="Continue to payment"
      busyLabel="Starting checkout…"
      showPhone={false}
      {...props}
    />
  );
}
