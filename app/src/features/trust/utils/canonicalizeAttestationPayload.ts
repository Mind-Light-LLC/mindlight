/**
 * MUST stay byte-for-byte identical to
 * `supabase/functions/_shared/attestationSigning.ts` canonicalize().
 * Used to verify ed25519 signatures in the browser on the public /verify page.
 */
export function canonicalizeAttestationPayload(payload: unknown): string {
  if (payload === null || typeof payload !== 'object') return JSON.stringify(payload);
  if (Array.isArray(payload))
    return '[' + payload.map(canonicalizeAttestationPayload).join(',') + ']';
  const obj = payload as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + canonicalizeAttestationPayload(obj[k])).join(',') +
    '}'
  );
}
