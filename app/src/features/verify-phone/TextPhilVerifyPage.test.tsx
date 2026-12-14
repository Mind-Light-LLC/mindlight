import { MemoryRouter, Route, Routes } from 'react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@api';
import TextPhilVerifyPage from './TextPhilVerifyPage';
import { PHIL_IMESSAGE_DISPLAY_NUMBER, PHIL_IMESSAGE_HANDLE } from './philImessage';

vi.mock('@api', () => ({
  api: {
    invoke: vi.fn(),
  },
}));

const HANDLE = '+14156954023';

function renderVerifyPage(
  initialEntry = '/verify-phone',
  props: { imessageHandle?: string | null; apple?: boolean } = {},
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/verify-phone" element={<TextPhilVerifyPage {...props} />} />
        <Route path="/" element={<div>Homepage Overview</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('TextPhilVerifyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats the phone number live as the user types and displays +1 (510) 579-9028 across all steps', async () => {
    const invokeMock = vi.mocked(api.invoke);
    invokeMock
      .mockResolvedValueOnce({
        data: { sent: true, phone: '+15105799028', channel: 'imessage', retryAfterSeconds: 50 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          verified: true,
          phone: '+15105799028',
          photonRegistered: true,
          assignedPhone: HANDLE,
          existingAccount: false,
        },
        error: null,
      });

    renderVerifyPage('/verify-phone', { imessageHandle: HANDLE, apple: true });

    expect(PHIL_IMESSAGE_HANDLE).toBe('+14156954023');
    expect(PHIL_IMESSAGE_DISPLAY_NUMBER).toBe('+1 (415) 695-4023');
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Text Phil over iMessage' })).toBeInTheDocument();

    const phoneInput = screen.getByLabelText('Mobile number');
    fireEvent.change(phoneInput, { target: { value: '5105' } });
    expect(phoneInput).toHaveValue('+1 (510) 5');

    fireEvent.change(phoneInput, { target: { value: '5105799028' } });
    expect(phoneInput).toHaveValue('+1 (510) 579-9028');

    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('verify-phone', {
        action: 'send',
        phone: '+15105799028',
        intent: 'public-imessage',
      });
    });

    // Dedicated Step 2: 6-digit verification code screen with formatted phone and 50s cooldown
    expect(await screen.findByText('Step 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Enter your 6-digit code' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter the 6-digit verification code sent to +1 (510) 579-9028 to activate iMessage with Phil.',
    );

    const resendBtn = screen.getByRole('button', { name: /Resend code \(50s\)/i });
    expect(resendBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Verification code'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and connect' }));

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('verify-phone', {
        action: 'check',
        phone: '+15105799028',
        code: '123456',
        intent: 'public-imessage',
      });
    });

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your number (+1 (510) 579-9028) is verified',
    );
    const openImessage = screen.getByRole('link', { name: /Open iMessage with Phil/i });
    expect(openImessage).toHaveAttribute('href', `imessage:${HANDLE}`);
    const createAccount = screen.getByRole('link', { name: /Create your account/i });
    expect(createAccount).toHaveAttribute(
      'href',
      '/onboarding?phone=%2B15105799028&verified=1&source=homepage-imessage',
    );
    expect(document.body.textContent ?? '').not.toContain('628');
  });

  it('enforces the 50-second resend cooldown and allows changing to a different number', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const invokeMock = vi.mocked(api.invoke);
    invokeMock
      .mockResolvedValueOnce({
        data: { sent: true, phone: '+14155550199', channel: 'imessage', retryAfterSeconds: 50 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { sent: true, phone: '+14155550199', channel: 'imessage', retryAfterSeconds: 50 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          verified: true,
          phone: '+14155550199',
          photonRegistered: true,
          assignedPhone: HANDLE,
          existingAccount: true,
        },
        error: null,
      });

    renderVerifyPage('/verify-phone?phone=%2B14155550199&intent=connect-workspace', {
      imessageHandle: HANDLE,
      apple: false,
    });

    expect(screen.getByLabelText('Mobile number')).toHaveValue('+1 (415) 555-0199');
    expect(screen.getByRole('status')).toHaveTextContent('Phil answers over iMessage');

    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    const codeInput = await screen.findByLabelText('Verification code');
    expect(codeInput).toBeDefined();

    // Resend button is locked for 50s and counts down to 0
    const lockedResend = screen.getByRole('button', { name: 'Resend code (50s)' });
    expect(lockedResend).toBeDisabled();
    fireEvent.click(lockedResend);
    expect(invokeMock).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(50_000);
    });

    const unlockedResend = screen.getByRole('button', { name: 'Resend code' });
    expect(unlockedResend).not.toBeDisabled();
    fireEvent.click(unlockedResend);

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledTimes(2);
    });

    fireEvent.change(screen.getByLabelText('Verification code'), {
      target: { value: '654321' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and connect' }));

    const continueLink = await screen.findByRole('link', { name: /Continue to your workspace/i });
    expect(continueLink).toHaveAttribute('href', '/login?prompt=email');
  });

  it('auto-sends the verification code and Phil text immediately when arriving from the iMessage portal with ?phone=', async () => {
    const invokeMock = vi.mocked(api.invoke);
    invokeMock.mockResolvedValueOnce({
      data: { sent: true, phone: '+14155550192', channel: 'imessage', retryAfterSeconds: 50 },
      error: null,
    });

    renderVerifyPage('/verify-phone?phone=%2B14155550192', {
      imessageHandle: HANDLE,
      apple: true,
    });

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('verify-phone', {
        action: 'send',
        phone: '+14155550192',
        intent: 'public-imessage',
      });
    });

    expect(await screen.findByText('Step 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Enter your 6-digit code' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter the 6-digit verification code sent to +1 (415) 555-0192 to activate iMessage with Phil.',
    );
  });
});
