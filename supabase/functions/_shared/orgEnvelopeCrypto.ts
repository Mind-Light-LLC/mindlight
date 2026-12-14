/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { decryptToken, encryptToken } from './encryption.ts';

/**
 * Envelope encryption: one data key per organisation, wrapped under the platform key.
 *
 * Why this exists. `_shared/encryption.ts` seals every ciphertext in the product
 * under a single secret, TOKEN_ENCRYPTION_KEY. That gives us no per customer
 * cryptographic boundary (one key compromise is a total compromise, and there is
 * nowhere to put a customer managed key later), and no mechanism by which a
 * cryptographic erasure claim could ever be true. The retention policy records
 * that consequence directly: docs/DATA_RETENTION_AND_DISPOSAL_POLICY.md carries a
 * TODO(erasure) block noting that a claim of "cryptographic erasure by destroying
 * encryption keys" was REMOVED because nothing performed it. This module is the
 * named mechanism. It does not make the claim.
 *
 * The failure this prevents, stated plainly: deleting a customer today means
 * finding and deleting every row that mentions them, and any row that is missed
 * stays readable forever. With a per org data key, destroying one row makes every
 * ciphertext sealed under it permanently unreadable in one operation.
 *
 * How it works. A data key (DEK) is 32 bytes from crypto.getRandomValues, used
 * with AES-256-GCM and a fresh 12 byte IV per encryption, which are exactly the
 * primitives encryption.ts already uses. The DEK itself never touches the
 * database in the clear: it is wrapped by encryptToken, so TOKEN_ENCRYPTION_KEY
 * stays in place and becomes the key encryption key. Nothing about the existing
 * encryptToken / decryptToken contract changes.
 *
 * What a reader must NOT assume:
 *
 * - **That every stored ciphertext is an org ciphertext.** Strings written before
 *   this module are raw base64 with no prefix; strings written by it are
 *   `mlv1:<keyVersion>:<base64>`. That asymmetry IS the migration path, and it
 *   works forever because base64 contains no colon, so the two forms can never be
 *   confused. `decryptForOrg` routes an unprefixed string to the legacy platform
 *   key path on purpose. No bulk re-encryption is required, and none is performed.
 * - **That a decrypt failure is an expired token.** A DEK that cannot be unwrapped
 *   throws. It never returns null or an empty string. connectorCredentials.ts
 *   documents why in its own header: a key rotation presenting as an ordinary
 *   expired credential would silently re-authorize.
 * - **That "destroyed" and "broken" are the same fact.** A destroyed key throws
 *   OrgKeyDestroyedError, which is deliberately distinguishable from
 *   OrgKeyUnavailableError. "This data was deliberately shredded" is an answer;
 *   "decryption failed" is an incident.
 * - **That a DEK is cached anywhere.** It is not, on purpose. Edge instances are
 *   reused across requests and across tenants, so a module level key cache is a
 *   cross tenant data leak waiting for the right two requests. Every call unwraps
 *   from the store. If caching is ever added it must be scoped to a single
 *   request and must carry the org id in the cache key.
 */

/** Prefix that marks a ciphertext as sealed under an org DEK rather than the platform key. */
export const ORG_CIPHERTEXT_PREFIX = 'mlv1';

/** Recorded on the key row so a future primitive change is a new value, not a reinterpretation. */
export const DEK_ALGORITHM = 'AES-256-GCM';

const SUBTLE_ALGORITHM = 'AES-GCM';
const DEK_BYTES = 32;
const IV_BYTES = 12;

/** One row of public.org_data_keys, in the shape this module reasons about. */
export interface OrgDataKeyRow {
  keyVersion: number;
  /** Wrapped DEK, or null once destroyed. Never the raw key. */
  wrappedDek: string | null;
  algorithm: string;
  destroyedAt: string | null;
}

/**
 * The database seam. Kept as an interface so the crypto is testable with a fake
 * store and no database, the same way account-erasure splits erasurePlan from
 * erasureStore. The Supabase backed implementation is orgEnvelopeStore.ts.
 */
export interface OrgKeyStore {
  /** Highest key_version for this org, destroyed or not. Null when none was ever minted. */
  latestKey(nonprofitId: string): Promise<OrgDataKeyRow | null>;
  /** One specific version, so old ciphertext keeps decrypting across a rotation. */
  keyAtVersion(nonprofitId: string, keyVersion: number): Promise<OrgDataKeyRow | null>;
  /**
   * Insert with `on conflict (nonprofit_id, key_version) do nothing`. Chosen over
   * an upsert because an upsert would let the loser of a race overwrite the
   * winner's DEK, and any data the winner had already sealed would become
   * unreadable. Do nothing plus a re-read makes the loser adopt the winner's key.
   */
  insertKeyIfAbsent(nonprofitId: string, key: OrgDataKeyRow): Promise<void>;
  /** Sets destroyed_at and nulls wrapped_dek on every live version. Returns rows affected. */
  destroyKeys(nonprofitId: string): Promise<number>;
}

/** The key material for this org was deliberately destroyed. Not an incident. */
export class OrgKeyDestroyedError extends Error {
  override readonly name = 'OrgKeyDestroyedError';
  constructor(
    readonly nonprofitId: string,
    readonly keyVersion: number,
  ) {
    super(
      `Data key v${keyVersion} for org ${nonprofitId} was destroyed; ciphertext sealed under it is permanently unreadable`,
    );
  }
}

/** The key material is missing, unwrappable, or the ciphertext names a version we do not hold. */
export class OrgKeyUnavailableError extends Error {
  override readonly name = 'OrgKeyUnavailableError';
  constructor(
    readonly nonprofitId: string,
    reason: string,
  ) {
    super(`Data key for org ${nonprofitId} is unavailable: ${reason}`);
  }
}

/** True when the value carries the org envelope prefix. Legacy ciphertext never does. */
export function isOrgCiphertext(value: string): boolean {
  return value.startsWith(`${ORG_CIPHERTEXT_PREFIX}:`);
}

function bytesToBase64(bytes: Uint8Array): string {
  // Chunked rather than a single spread: String.fromCharCode(...bytes) overflows
  // the argument stack on large inputs, which would turn a long credential into
  // an intermittent RangeError.
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

async function importDek(raw: Uint8Array): Promise<CryptoKey> {
  // Copy into a fresh Uint8Array so the key bytes sit over a plain ArrayBuffer.
  // TypeScript 5.7 types `Uint8Array` over `ArrayBufferLike`, which `importKey`'s
  // BufferSource parameter rejects; the copy is 32 bytes and keeps the call typed.
  const keyBytes = new Uint8Array(raw);
  return await crypto.subtle.importKey('raw', keyBytes, { name: SUBTLE_ALGORITHM }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Unwraps a row's DEK under the platform key. Throws on every failure path, by design. */
async function unwrapDek(nonprofitId: string, row: OrgDataKeyRow): Promise<CryptoKey> {
  if (row.destroyedAt !== null) throw new OrgKeyDestroyedError(nonprofitId, row.keyVersion);
  if (!row.wrappedDek) {
    // A live row with no key material means the check constraint was bypassed.
    // Treat it as unavailable rather than guessing which of the two it meant.
    throw new OrgKeyUnavailableError(nonprofitId, `v${row.keyVersion} carries no wrapped key`);
  }
  if (row.algorithm !== DEK_ALGORITHM) {
    throw new OrgKeyUnavailableError(
      nonprofitId,
      `v${row.keyVersion} was sealed with ${row.algorithm}, which this build cannot read`,
    );
  }
  let raw: Uint8Array;
  try {
    raw = base64ToBytes(await decryptToken(row.wrappedDek));
  } catch (cause) {
    // Almost always a changed TOKEN_ENCRYPTION_KEY. Never swallowed: continuing
    // would present a key rotation as ordinary missing data.
    throw new OrgKeyUnavailableError(
      nonprofitId,
      `v${row.keyVersion} could not be unwrapped under the platform key (${String(cause)})`,
    );
  }
  if (raw.length !== DEK_BYTES) {
    throw new OrgKeyUnavailableError(
      nonprofitId,
      `v${row.keyVersion} unwrapped to ${raw.length} bytes, expected ${DEK_BYTES}`,
    );
  }
  return await importDek(raw);
}

/**
 * The org's current key, minting version 1 on first use.
 *
 * An org whose only key versions are destroyed throws rather than quietly minting
 * a replacement: silently resurrecting a shredded org would make a destruction
 * record meaningless. A rotation is expected to mint N+1 BEFORE destroying N, so
 * it never passes through this state.
 */
async function currentDek(
  store: OrgKeyStore,
  nonprofitId: string,
): Promise<{ keyVersion: number; key: CryptoKey }> {
  const existing = await store.latestKey(nonprofitId);
  if (existing) {
    return { keyVersion: existing.keyVersion, key: await unwrapDek(nonprofitId, existing) };
  }

  const minted: OrgDataKeyRow = {
    keyVersion: 1,
    wrappedDek: await encryptToken(
      bytesToBase64(crypto.getRandomValues(new Uint8Array(DEK_BYTES))),
    ),
    algorithm: DEK_ALGORITHM,
    destroyedAt: null,
  };
  await store.insertKeyIfAbsent(nonprofitId, minted);

  // Re-read rather than trusting the row we just built: under a concurrent first
  // use the insert may have been the no-op, and the winner's DEK is the one that
  // everything else in this org is going to be sealed under.
  const settled = await store.latestKey(nonprofitId);
  if (!settled) {
    throw new OrgKeyUnavailableError(nonprofitId, 'key row absent immediately after insert');
  }
  return { keyVersion: settled.keyVersion, key: await unwrapDek(nonprofitId, settled) };
}

/**
 * Encrypts under the org's data key and returns a self describing ciphertext,
 * `mlv1:<keyVersion>:<base64(iv || ciphertext || tag)>`.
 */
export async function encryptForOrg(
  store: OrgKeyStore,
  nonprofitId: string,
  plaintext: string,
): Promise<string> {
  const { keyVersion, key } = await currentDek(store, nonprofitId);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: SUBTLE_ALGORITHM, iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  const combined = new Uint8Array(iv.length + sealed.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(sealed), iv.length);
  return `${ORG_CIPHERTEXT_PREFIX}:${keyVersion}:${bytesToBase64(combined)}`;
}

/**
 * Decrypts either format. A prefixed string is routed to the org key named in it;
 * an unprefixed string is legacy and goes to the platform key path unchanged.
 * That fallback is what lets this ship without a bulk re-encryption.
 */
export async function decryptForOrg(
  store: OrgKeyStore,
  nonprofitId: string,
  ciphertext: string,
): Promise<string> {
  if (!isOrgCiphertext(ciphertext)) return await decryptToken(ciphertext);

  const versionStart = ORG_CIPHERTEXT_PREFIX.length + 1;
  const payloadStart = ciphertext.indexOf(':', versionStart);
  if (payloadStart < 0) {
    throw new OrgKeyUnavailableError(nonprofitId, 'ciphertext carries no key version');
  }
  const keyVersion = Number(ciphertext.slice(versionStart, payloadStart));
  if (!Number.isInteger(keyVersion) || keyVersion < 1) {
    throw new OrgKeyUnavailableError(nonprofitId, 'ciphertext carries an unreadable key version');
  }

  const row = await store.keyAtVersion(nonprofitId, keyVersion);
  if (!row) throw new OrgKeyUnavailableError(nonprofitId, `no key row for v${keyVersion}`);

  const key = await unwrapDek(nonprofitId, row);
  const combined = base64ToBytes(ciphertext.slice(payloadStart + 1));
  const plain = await crypto.subtle.decrypt(
    { name: SUBTLE_ALGORITHM, iv: combined.slice(0, IV_BYTES) },
    key,
    combined.slice(IV_BYTES),
  );
  return new TextDecoder().decode(plain);
}

/**
 * The crypto shred. Marks every live key version for the org destroyed and drops
 * its wrapped key, after which every ciphertext sealed under those versions is
 * permanently unreadable. The rows survive, so the record that a key existed
 * outlives the key.
 *
 * NOTHING CALLS THIS TODAY, and that is deliberate rather than unfinished.
 * Account erasure is per USER; a data key is per ORG. Destroying an org key while
 * erasing one member would destroy the other members' data, so wiring it into the
 * per user purge would be a data loss bug rather than a feature. It becomes a
 * caller when an org level deletion path exists.
 */
export async function destroyOrgKey(store: OrgKeyStore, nonprofitId: string): Promise<number> {
  return await store.destroyKeys(nonprofitId);
}
