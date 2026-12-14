/** Digits-only EIN for API / URL consistency (9 chars when valid). */
export function normalizeEinDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/\D/g, '');
  return d.length === 9 ? d : null;
}

export function formatEinDisplay(digits: string): string {
  if (digits.length !== 9) return digits;
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}
