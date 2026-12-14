import { canonicalizeAttestationPayload } from './canonicalizeAttestationPayload';

function decodeBase64(b64: string): Uint8Array<ArrayBuffer> {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const bin = atob(normalized + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function verifyAttestationInBrowser(
  claimValue: unknown,
  signatureBase64: string,
  publicKeyBase64: string,
): Promise<boolean> {
  try {
    const publicKey = await crypto.subtle.importKey(
      'raw',
      decodeBase64(publicKeyBase64),
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
    const bytes = new TextEncoder().encode(canonicalizeAttestationPayload(claimValue));
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      publicKey,
      decodeBase64(signatureBase64),
      bytes,
    );
  } catch {
    return false;
  }
}
