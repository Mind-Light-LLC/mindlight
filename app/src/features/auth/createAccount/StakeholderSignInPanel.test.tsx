import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const googleSpy = vi.fn();
const sendOtpSpy = vi.fn((e: React.FormEvent) => e.preventDefault());
const setPhoneSpy = vi.fn();

const hookState = {
  method: 'email' as 'email' | 'phone',
  otpSent: false,
};

vi.mock('./useStakeholderSignIn', () => ({
  useStakeholderSignIn: () => ({
    method: hookState.method,
    switchMethod: vi.fn(),
    email: 'lead@mindlight.studio',
    setEmail: vi.fn(),
    phone: '(510) 555-0134',
    setPhone: setPhoneSpy,
    destination: hookState.method === 'phone' ? '(510) 555-0134' : 'lead@mindlight.studio',
    otpCode: '',
    setOtpCode: vi.fn(),
    otpSent: hookState.otpSent,
    assentChecked: true,
    setAssentChecked: vi.fn(),
    busy: false,
    errorMessage: null,
    handleGoogle: googleSpy,
    handleSendOtp: sendOtpSpy,
    handleVerifyOtp: vi.fn(),
    resetOtpEmail: vi.fn(),
  }),
}));

import StakeholderSignInPanel from './StakeholderSignInPanel';

const renderPanel = () =>
  render(
    <MemoryRouter>
      <StakeholderSignInPanel
        door="nonprofit"
        initialInviteToken={null}
        participation={null}
        onSignedIn={vi.fn()}
      />
    </MemoryRouter>,
  );

describe('StakeholderSignInPanel', () => {
  beforeEach(() => {
    hookState.method = 'email';
    hookState.otpSent = false;
    vi.clearAllMocks();
  });

  it('collects both email and mobile number, places Terms below Send verification code, and places Google sign-in below', () => {
    renderPanel();

    const emailField = screen.getByLabelText('Email address');
    const phoneField = screen.getByLabelText('Mobile number');
    const sendButton = screen.getByTestId('stakeholder-send-otp-btn');
    const assentCheckbox = screen.getByTestId('stakeholder-assent-checkbox');
    const googleButton = screen.getByRole('button', { name: 'Continue with Google' });

    expect(emailField).toBeInTheDocument();
    expect(phoneField).toHaveAttribute('type', 'tel');
    expect(phoneField).toHaveAccessibleDescription(
      'We keep both your email and phone on file for account security and Phil updates.',
    );

    // DOM order: Send verification code -> Terms checkbox -> Continue with Google
    expect(
      sendButton.compareDocumentPosition(assentCheckbox) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      assentCheckbox.compareDocumentPosition(googleButton) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(googleButton).toContainElement(screen.getByTestId('google-logo'));
    fireEvent.click(googleButton);
    expect(googleSpy).toHaveBeenCalledTimes(1);
  });

  it('sends the email code and formats mobile number input', () => {
    renderPanel();

    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '5105550199' } });
    expect(setPhoneSpy).toHaveBeenCalledWith('5105550199');

    fireEvent.click(screen.getByTestId('stakeholder-send-otp-btn'));
    expect(sendOtpSpy).toHaveBeenCalledTimes(1);
  });

  it('shows the 6-digit code input on the verification step', () => {
    hookState.otpSent = true;
    renderPanel();

    expect(
      screen.getByLabelText('6-digit verification code sent to lead@mindlight.studio'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use a different email' })).toBeInTheDocument();
  });
});
