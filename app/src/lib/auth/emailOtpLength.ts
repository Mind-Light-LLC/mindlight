/**
 * Supabase Auth email OTP length (recovery, magic link / email OTP, etc.).
 * Default 6 matches Supabase when Email OTP length is set to 6 (Authentication → Providers → Email).
 * If your project sends 8 (or another length 6–12), set VITE_EMAIL_OTP_LENGTH in .env.local and the AWS build environment.
 */
export function getEmailOtpDigitLength(): number {
  const raw = import.meta.env.VITE_EMAIL_OTP_LENGTH;
  const n = typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN;
  if (Number.isFinite(n) && n >= 6 && n <= 12) {
    return n;
  }
  return 6;
}
