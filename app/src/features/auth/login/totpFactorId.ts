/** Resolve TOTP factor id from Supabase `listMfaFactors()` payload shapes. */
export function extractTotpFactorId(factors: unknown): string | undefined {
  if (factors == null || typeof factors !== 'object') return undefined;
  const rec = factors as Record<string, unknown>;
  const candidate = Array.isArray(rec.totp) ? rec.totp : Array.isArray(factors) ? factors : null;
  if (!candidate || !Array.isArray(candidate)) return undefined;
  const found = candidate.find(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      ((item as { factor_type?: string }).factor_type === 'totp' ||
        (item as { factorType?: string }).factorType === 'totp'),
  ) as { id?: string } | undefined;
  return found?.id ?? (candidate[0] as { id?: string } | undefined)?.id;
}
