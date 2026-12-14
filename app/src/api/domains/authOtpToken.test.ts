import { describe, it, expect } from 'vitest';
import { normalizeOtpToken } from './auth';

/**
 * The defect, stated as a test so it cannot come back.
 *
 * Our auth email prints a six digit code split for readability: 202215 is
 * shown as "202 215" (formatOtpForEmailDisplay, supabase/functions/
 * send-auth-email). Every OTP input in the app called `.trim()`, which strips
 * the ends and not the middle, so the exact string a person was shown and
 * copied reached Supabase intact and came back "Token has expired or is
 * invalid". Reported live on 2026-08-23 while trying to pay a film invoice.
 */
describe('normalizeOtpToken', () => {
  it('accepts the code EXACTLY as our own email prints it', () => {
    expect(normalizeOtpToken('202 215')).toBe('202215');
    expect(normalizeOtpToken('5371 42')).toBe('537142');
  });

  it('survives the other shapes a paste actually arrives in', () => {
    expect(normalizeOtpToken('  202215  ')).toBe('202215');
    expect(normalizeOtpToken('202 215')).toBe('202215'); // non-breaking space
    expect(normalizeOtpToken('202\t215')).toBe('202215');
    expect(normalizeOtpToken('202\n215')).toBe('202215');
    expect(normalizeOtpToken('2 0 2 2 1 5')).toBe('202215');
  });

  it('never strips letters, because not every token is numeric', () => {
    // recovery and magiclink tokens are not digits. A \D filter would look
    // like it fixed this bug and would silently destroy those instead.
    expect(normalizeOtpToken('ab12 cd34')).toBe('ab12cd34');
    expect(normalizeOtpToken('pkce_1a2b3c')).toBe('pkce_1a2b3c');
  });

  it('is total: null and undefined do not throw', () => {
    expect(normalizeOtpToken(undefined as unknown as string)).toBe('');
    expect(normalizeOtpToken(null as unknown as string)).toBe('');
  });

  it('leaves an already clean code untouched', () => {
    expect(normalizeOtpToken('202215')).toBe('202215');
  });
});
