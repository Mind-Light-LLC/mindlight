import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { SMS_PROGRAM_NUMBER } from '@data/legal/smsProgram';
import { TextPhilCard } from './TextPhilCard';

const profileMock = vi.fn();
const fetchProfile = vi.fn();
const sendPhoneCode = vi.fn();

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: profileMock(), fetchProfile }),
}));

vi.mock('@api', () => ({
  verificationSelfApi: {
    sendPhoneCode: (params: { phone: string }) => sendPhoneCode(params),
    checkPhoneCode: vi.fn(),
  },
}));

describe('TextPhilCard', () => {
  beforeEach(() => {
    profileMock.mockReset();
    fetchProfile.mockReset();
    sendPhoneCode.mockReset();
  });

  it('offers phone verification and hides the number before the phone is verified', () => {
    profileMock.mockReturnValue({ phone: null, phone_verified_at: null });
    render(<TextPhilCard />);
    expect(screen.getByText(/Verify your mobile number and you can text Phil/)).toBeTruthy();
    expect(screen.queryByText(SMS_PROGRAM_NUMBER)).toBeNull();
    expect(screen.getByTestId('text-phil-verify').textContent).toBe('Verify your phone');
  });

  it('opens the existing verify-phone dialog and sends a code through the same API', async () => {
    profileMock.mockReturnValue({ phone: '+16265550114', phone_verified_at: null });
    sendPhoneCode.mockResolvedValue({ error: null });
    render(<TextPhilCard />);
    fireEvent.click(screen.getByTestId('text-phil-verify'));
    expect(screen.getByLabelText('Mobile number')).toBeTruthy();
    fireEvent.click(screen.getByText('Send code'));
    await screen.findByLabelText('Verification code');
    expect(sendPhoneCode).toHaveBeenCalledWith({ phone: '+16265550114' });
  });

  it('shows the shared number once the phone is verified, and never asks for YES', () => {
    profileMock.mockReturnValue({
      phone: '+16265550114',
      phone_verified_at: '2026-10-06T12:00:00Z',
    });
    const { container } = render(<TextPhilCard />);
    expect(screen.getByText(SMS_PROGRAM_NUMBER)).toBeTruthy();
    const text = container.textContent ?? '';
    expect(text).toContain('Text START to that number once');
    expect(text).toContain('Text STOP at any time');
    expect(text).not.toMatch(/\bYES\b/i);
    expect(text).not.toContain('!');
    expect(screen.queryByTestId('text-phil-verify')).toBeNull();
  });
});
