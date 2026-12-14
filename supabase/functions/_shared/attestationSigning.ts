/**
 * attestationSigning.ts — Ed25519 signing helper for Verified Nonprofit
 * Graph attestations. Imported by every Edge function that emits rows into
 * public.verification_attestations.
 *
 * Lifecycle:
 *   1. The active signing key is fetched once via the service_role-only
 *      wrapper `public.get_active_verification_signing_secret()` and cached
 *      for the lifetime of the Edge function worker.
 *   2. `signAttestation(claimValue)` returns `{ signature, signingKeyId }`.
 *      Both fields go straight into the matching columns on
 *      `verification_attestations`.
 *   3. `verifyAttestation(claimValue, signature, publicKeyBase64)` runs a
 *      pure browser-safe verification (also used by the public
 *      /verify/{ein} page).
 *
 * Canonicalization:
 *   The signed bytes are a canonical UTF-8 JSON encoding of `claimValue`,
 *   produced by `canonicalize()` below — sorted object keys, no extra
 *   whitespace, JSON.stringify on primitives. This is the contract every
 *   signer + verifier must agree on; do not change without rotating keys.
 */

import { createClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getSupabaseAdminKey } from './supabaseSecretKey.ts';
import { encodeBase64, decodeBase64 as decodeBase64Raw } from 'jsr:@std/encoding@0.224.3/base64';

/**
 * Base64 to bytes, in a form WebCrypto will accept.
 *
 * TypeScript 5.7 made `Uint8Array` generic over its backing buffer, so what
 * `@std/encoding` returns is `Uint8Array<ArrayBufferLike>` and no longer
 * satisfies `BufferSource`, whose view type is pinned to `ArrayBuffer`. Nothing
 * about the bytes changed; only the type did. `slice()` copies into a fresh
 * array whose buffer really is an `ArrayBuffer`, which is a real conversion
 * rather than a cast asserting something the compiler just disproved.
 */
function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  return decodeBase64Raw(value).slice();
}

// ─── Canonicalization ────────────────────────────────────────────────────

/**
 * Stable canonical JSON encoding for signing.
 * Sorts object keys; renders arrays and primitives via JSON.stringify.
 * Must be byte-for-byte identical to the encoder in
 * `scripts/tools/verification/setup_signing_key.ts` and
 * `src/features/trust/utils/verifyAttestation.ts`.
 */
export function canonicalize(payload: unknown): string {
  if (payload === null || typeof payload !== 'object') return JSON.stringify(payload);
  if (Array.isArray(payload)) return '[' + payload.map(canonicalize).join(',') + ']';
  const obj = payload as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(obj[k])).join(',') + '}';
}

// ─── Key cache ───────────────────────────────────────────────────────────

interface CachedKey {
  keyId: string;
  publicKey: string;
  privateKey: CryptoKey;
}

let cachedKey: CachedKey | null = null;

function getServiceClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseAdminKey();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and admin key must be set');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadActiveKey(): Promise<CachedKey> {
  if (cachedKey) return cachedKey;
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .rpc('get_active_verification_signing_secret')
    .single<{ key_id: string; public_key: string; private_key: string }>();
  if (error) throw new Error(`Failed to load active signing key: ${error.message}`);
  if (!data) {
    throw new Error(
      'No active verification signing key configured. Run scripts/tools/verification/setup_signing_key.ts.',
    );
  }
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    decodeBase64(data.private_key),
    { name: 'Ed25519' },
    false,
    ['sign'],
  );
  cachedKey = { keyId: data.key_id, publicKey: data.public_key, privateKey };
  return cachedKey;
}

/** Force the next call to re-load the active key. Use after rotation. */
export function clearSigningKeyCache(): void {
  cachedKey = null;
}

// ─── Signing ─────────────────────────────────────────────────────────────

export interface SignedAttestation {
  signature: string;
  signingKeyId: string;
}

/**
 * Sign an attestation payload with the active Ed25519 key.
 * Returns base64-encoded signature + the key id to store alongside it.
 *
 * The payload that gets signed is the canonical encoding of `claimValue`.
 * Anything outside `claimValue` (e.g. nonprofit_id, source, checked_at) is
 * intentionally NOT part of the signed bytes — the signature attests to the
 * claim's content, not its envelope.
 */
export async function signAttestation(claimValue: unknown): Promise<SignedAttestation> {
  const { keyId, privateKey } = await loadActiveKey();
  const bytes = new TextEncoder().encode(canonicalize(claimValue));
  const signature = await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, bytes);
  return {
    signature: encodeBase64(new Uint8Array(signature)),
    signingKeyId: keyId,
  };
}

/**
 * Verify a signature against a known public key. Used by the public
 * verification page and the agent-facing API. Pure crypto — no DB access.
 */
export async function verifyAttestation(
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
    const bytes = new TextEncoder().encode(canonicalize(claimValue));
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

// ─── Convenience: build + sign a batch of attestations ───────────────────

export interface AttestationDraft {
  nonprofit_id?: string | null;
  ein_norm: string;
  claim_type: string;
  claim_value: unknown;
  source: string;
  source_version?: string | null;
  source_url?: string | null;
  expires_at?: string | null; // ISO timestamp
}

export interface AttestationRow extends AttestationDraft {
  signature: string;
  signing_key_id: string;
}

/**
 * Sign a batch of attestation drafts. Each draft becomes one row ready for
 * bulk insert into public.verification_attestations.
 * The same active key is used for the whole batch (single key fetch).
 */
export async function signAttestationBatch(drafts: AttestationDraft[]): Promise<AttestationRow[]> {
  const { keyId, privateKey } = await loadActiveKey();
  const encoder = new TextEncoder();
  const out: AttestationRow[] = [];
  for (const draft of drafts) {
    const bytes = encoder.encode(canonicalize(draft.claim_value));
    const sig = await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, bytes);
    out.push({
      ...draft,
      signature: encodeBase64(new Uint8Array(sig)),
      signing_key_id: keyId,
    });
  }
  return out;
}
