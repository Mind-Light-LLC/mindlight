const regionDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

/** Format a 9-digit US EIN as XX-XXXXXXX; return original string otherwise. */
export function formatEin(ein: string | null | undefined): string {
  if (!ein) return '';
  const digits = String(ein).replace(/\D/g, '');
  return digits.length === 9 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : String(ein);
}

/** Human-readable English country name for non-US ISO-2 codes; empty string for US or blank. */
export function formatNonUsCountry(country: string | null | undefined): string {
  const code = (country ?? '').trim();
  if (!code) return '';
  const upper = code.toUpperCase();
  if (upper === 'US' || upper === 'USA' || upper === 'UNITED STATES') return '';
  if (/^[A-Z]{2}$/.test(upper) && regionDisplayNames) {
    try {
      const resolved = regionDisplayNames.of(upper);
      if (resolved && resolved !== upper) return resolved;
    } catch {
      return code;
    }
  }
  return code;
}
