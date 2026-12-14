import { formatUsPhone } from '@lib/usPhone';

/** Longest number the international numbering plan allows, country code included. */
const MAX_INTERNATIONAL_DIGITS = 15;
const MIN_INTERNATIONAL_DIGITS = 8;

/**
 * The number in the `+15105550134` shape the sign-in service expects.
 *
 * A bare 10 digit number, or 11 digits starting with 1, is read as a US or
 * Canadian mobile. Any other country must be typed with its `+` country code,
 * because guessing a country from a digit count sends codes to strangers.
 * Returns an empty string when the input cannot be a phone number.
 */
export function toSignInPhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (
    trimmed.startsWith('+') &&
    digits.length >= MIN_INTERNATIONAL_DIGITS &&
    digits.length <= MAX_INTERNATIONAL_DIGITS
  ) {
    return `+${digits}`;
  }
  return '';
}

/** Format the field while the person types: `(510) 555-0134`, or `+44...` kept as digits. */
export function formatSignInPhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('+')) return formatUsPhone(trimmed);
  const digits = trimmed.replace(/\D/g, '').slice(0, MAX_INTERNATIONAL_DIGITS);
  if (!digits) return '+';
  if (digits.startsWith('1')) return `+1 ${formatUsPhone(digits.slice(1, 11))}`.trim();
  return `+${digits}`;
}
