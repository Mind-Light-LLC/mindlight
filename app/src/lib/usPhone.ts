function nationalDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

/** `(415) 555-0134` while the person is typing. Keeps at most 10 national digits. */
export function formatUsPhone(raw: string): string {
  const national = nationalDigits(raw).slice(0, 10);
  if (national.length === 0) return '';
  if (national.length < 4) return `(${national}`;
  if (national.length < 7) return `(${national.slice(0, 3)}) ${national.slice(3)}`;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}

/** Empty is valid. A filled value must be a 10-digit US number, optional leading 1. */
export function isValidUsPhone(raw: string): boolean {
  if (!raw.trim()) return true;
  return nationalDigits(raw).length === 10;
}

/** Format a stored US number for display. Leave anything else as it was written. */
export function displayUsPhone(raw: string | null | undefined): string {
  const value = raw ?? '';
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10 || (digits.length === 11 && digits.startsWith('1'))) {
    return formatUsPhone(value);
  }
  return value;
}
