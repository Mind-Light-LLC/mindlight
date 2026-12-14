/** IRS EIN display: XX-XXXXXXX (digits only in state; mask for display). */

const EIN_LEN = 9;

export function einDigitsOnly(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, EIN_LEN);
}

/** Formats up to 9 digits as `12-3456789` for the input value. */
export function formatEinForInput(digits: string): string {
  const d = einDigitsOnly(digits);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}-${d.slice(2)}`;
}
