import React, { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StaffEmailOtpStage } from './hooks/useStaffEmailOtpLogin';
import StaffLoginPage from './StaffLoginPage';

interface MockStaffFlow {
  loginStage: StaffEmailOtpStage;
  email: string;
  setEmail: (value: string) => void;
  pendingOtpEmail: string;
  loading: boolean;
  localError: string;
  setLocalError: (value: string) => void;
  otpCode: string[];
  setOtpCode: React.Dispatch<React.SetStateAction<string[]>>;
  otpRefs: React.MutableRefObject<HTMLInputElement[]>;
  emailOtpDigitLen: number;
  displayError: string | null;
  handleSendCode: (event: React.FormEvent) => Promise<void>;
  handleVerifyEmailOtp: () => Promise<void>;
  handleUseDifferentEmail: () => void;
  handleResendEmailCode: () => Promise<void>;
  handleOtpChange: (index: number, value: string, maxLen: number) => void;
  handleOtpKeyDown: (index: number, event: React.KeyboardEvent<HTMLInputElement>) => void;
  handleVerifyMfaSubmit: () => Promise<void>;
  handleMfaCancel: () => Promise<void>;
  clearAuthError: () => void;
}

const mockUseStaffEmailOtpLogin = vi.fn<() => MockStaffFlow>();

vi.mock('./hooks/useStaffEmailOtpLogin', () => ({
  useStaffEmailOtpLogin: () => mockUseStaffEmailOtpLogin(),
}));

vi.mock('./components/StaffEmailEntrySection', () => ({
  default: ({ email, errorMessage }: { email: string; errorMessage: string | null }) => (
    <div data-testid="staff-email-entry">
      <span>{email}</span>
      {errorMessage ? <span>{errorMessage}</span> : null}
    </div>
  ),
}));

vi.mock('../login/RecoveryVerifySection', () => ({
  default: ({
    recoveryInput,
    verificationTitle,
    setLoginStage,
  }: {
    recoveryInput: string;
    verificationTitle: string;
    setLoginStage: (stage: string) => void;
  }) => (
    <div data-testid="staff-otp-verify">
      <span>{verificationTitle}</span>
      <span>{recoveryInput}</span>
      <button type="button" onClick={() => setLoginStage('staff_email')}>
        noop-stage
      </button>
    </div>
  ),
}));

vi.mock('../login/MfaVerificationSection', () => ({
  default: () => <div data-testid="staff-mfa-verify">mfa</div>,
}));

function makeFlow(overrides: Partial<MockStaffFlow> = {}): MockStaffFlow {
  const refs = createRef<HTMLInputElement[]>() as React.MutableRefObject<HTMLInputElement[]>;
  refs.current = [];
  return {
    loginStage: 'staff_email',
    email: 'staff@mindlight.studio',
    setEmail: vi.fn(),
    pendingOtpEmail: 'staff@mindlight.studio',
    loading: false,
    localError: '',
    setLocalError: vi.fn(),
    otpCode: ['', '', '', '', '', ''],
    setOtpCode: vi.fn(),
    otpRefs: refs,
    emailOtpDigitLen: 6,
    displayError: null,
    handleSendCode: vi.fn(async () => {}),
    handleVerifyEmailOtp: vi.fn(async () => {}),
    handleUseDifferentEmail: vi.fn(),
    handleResendEmailCode: vi.fn(async () => {}),
    handleOtpChange: vi.fn(),
    handleOtpKeyDown: vi.fn(),
    handleVerifyMfaSubmit: vi.fn(async () => {}),
    handleMfaCancel: vi.fn(async () => {}),
    clearAuthError: vi.fn(),
    ...overrides,
  };
}

describe('StaffLoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the staff email stage, sets document title, and links to mindlight.studio', () => {
    mockUseStaffEmailOtpLogin.mockReturnValue(makeFlow({ loginStage: 'staff_email' }));
    render(<StaffLoginPage />);

    expect(document.title).toContain('Staff sign in');
    expect(screen.getByTestId('staff-email-entry')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'mindlight.studio' })).toHaveAttribute(
      'href',
      'https://mindlight.studio',
    );
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      'https://mindlight.studio/privacy',
    );
  });

  it('renders the email OTP stage and floating error banner when displayError is set', () => {
    mockUseStaffEmailOtpLogin.mockReturnValue(
      makeFlow({
        loginStage: 'staff_otp',
        displayError: 'Invalid verification code.',
      }),
    );
    render(<StaffLoginPage />);

    expect(screen.getByTestId('staff-otp-verify')).toBeInTheDocument();
    expect(screen.getByText('Invalid verification code.')).toBeInTheDocument();
    screen.getByRole('button', { name: 'noop-stage' }).click();
  });

  it('renders the MFA verification stage when required', () => {
    mockUseStaffEmailOtpLogin.mockReturnValue(makeFlow({ loginStage: 'mfa_verification' }));
    render(<StaffLoginPage />);

    expect(screen.getByTestId('staff-mfa-verify')).toBeInTheDocument();
  });
});
