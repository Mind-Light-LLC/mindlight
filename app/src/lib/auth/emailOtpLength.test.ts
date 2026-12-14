import { afterEach, describe, expect, it, vi } from 'vitest';
import { getEmailOtpDigitLength } from './emailOtpLength';

describe('getEmailOtpDigitLength', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to 6 when VITE_EMAIL_OTP_LENGTH is unset', () => {
    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', '');
    expect(getEmailOtpDigitLength()).toBe(6);
  });

  it('accepts configured integer lengths between 6 and 12 inclusive', () => {
    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', '8');
    expect(getEmailOtpDigitLength()).toBe(8);

    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', '12');
    expect(getEmailOtpDigitLength()).toBe(12);
  });

  it('falls back to 6 when VITE_EMAIL_OTP_LENGTH is outside 6..12 or non-numeric', () => {
    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', '5');
    expect(getEmailOtpDigitLength()).toBe(6);

    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', '13');
    expect(getEmailOtpDigitLength()).toBe(6);

    vi.stubEnv('VITE_EMAIL_OTP_LENGTH', 'not-a-number');
    expect(getEmailOtpDigitLength()).toBe(6);
  });
});
