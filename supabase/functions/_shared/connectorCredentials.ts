/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { decryptForOrg, encryptForOrg } from './orgEnvelopeCrypto.ts';
import { createOrgKeyStore } from './orgEnvelopeStore.ts';

/**
 * The one way connector credentials are read and written.
 *
 * Replaces `integration_connectors.auth_metadata`, a column that never existed.
 * See supabase/migrations/20260804213500_connector_credentials.sql for the whole
 * account of how 48 references to a non-existent column stayed invisible.
 *
 * The contract this module enforces, and the reason it is a module rather than
 * an object literal at each call site:
 *
 * - **Plaintext never leaves.** `saveConnectorTokens` takes plaintext and
 *   encrypts on the way in; `loadConnectorTokens` decrypts on the way out.
 *   Nothing outside this file handles a ciphertext string, so no caller can
 *   forget to encrypt one.
 * - **A missing row is `null`, not a throw.** An org that has not connected a
 *   provider is the normal case, not an error.
 * - **A row that cannot be decrypted IS a throw.** That means the ciphertext was
 *   written under a different key, and continuing would present a key rotation as
 *   an ordinary expired token and silently re-authorize.
 *
 * Since 2026-09-03 the sealing key is the writing org's own data key rather than
 * the platform key directly, via _shared/orgEnvelopeCrypto.ts, so destroying one
 * key row makes that org's credentials unreadable in a single operation.
 * TOKEN_ENCRYPTION_KEY is unchanged; it now wraps the data key instead of the
 * token. Reads accept BOTH formats: a `mlv1:` prefix means an org key, no prefix
 * means the legacy platform key. Do not assume every stored row is one or the
 * other, and do not re-encrypt in bulk to make them uniform. Prod held zero
 * connector_credentials rows when this landed (verified by count, not by
 * inference), so there is nothing to migrate and the fallback exists for rows
 * written by an older deploy.
 */

export interface ConnectorTokens {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  extra: Record<string, unknown>;
}

export interface SaveConnectorTokensInput {
  nonprofitId: string;
  provider: string;
  connectorId?: string | null;
  /** Plaintext. Encrypted here, never by the caller. */
  accessToken?: string | null;
  refreshToken?: string | null;
  /** Seconds until expiry, as OAuth returns it. */
  expiresIn?: number | null;
  /** Absolute expiry, when the provider gives one instead of a duration. */
  expiresAt?: string | null;
  /** Non-secret auth extras such as a QuickBooks realm_id. */
  extra?: Record<string, unknown>;
}

const DEFAULT_EXPIRY_SECONDS = 3600;

export async function saveConnectorTokens(
  supabase: any,
  input: SaveConnectorTokensInput,
): Promise<void> {
  const expiresAt =
    input.expiresAt ??
    new Date(Date.now() + (input.expiresIn ?? DEFAULT_EXPIRY_SECONDS) * 1000).toISOString();

  const keys = createOrgKeyStore(supabase);

  const row = {
    nonprofit_id: input.nonprofitId,
    // NOT NULL with no default, per the row contract. Set here, once, so no
    // adapter can forget it the way QuickBooks forgot chart_of_accounts.tenant_id.
    tenant_id: input.nonprofitId,
    provider: input.provider,
    connector_id: input.connectorId ?? null,
    encrypted_access_token: input.accessToken
      ? await encryptForOrg(keys, input.nonprofitId, input.accessToken)
      : null,
    // A refresh grant that returns no new refresh token means keep the old one.
    // Overwriting it with null here would log the org out at the next expiry.
    encrypted_refresh_token: input.refreshToken
      ? await encryptForOrg(keys, input.nonprofitId, input.refreshToken)
      : undefined,
    token_expires_at: expiresAt,
    extra: input.extra ?? {},
    updated_at: new Date().toISOString(),
  };

  const payload = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));

  const { error } = await supabase
    .from('connector_credentials')
    .upsert(payload, { onConflict: 'nonprofit_id,provider' });

  // Thrown, not logged. A credential write that fails leaves the connector row
  // saying 'connected' with nothing behind it, which is the exact failure this
  // whole table exists to end.
  if (error) throw new Error(`Failed to store ${input.provider} credentials: ${error.message}`);
}

export async function loadConnectorTokens(
  supabase: any,
  nonprofitId: string,
  provider: string,
): Promise<ConnectorTokens | null> {
  const { data, error } = await supabase
    .from('connector_credentials')
    .select('encrypted_access_token, encrypted_refresh_token, token_expires_at, extra')
    .eq('nonprofit_id', nonprofitId)
    .eq('provider', provider)
    .maybeSingle();

  if (error) throw new Error(`Failed to read ${provider} credentials: ${error.message}`);
  if (!data) return null;

  // decryptForOrg routes by prefix: an org-key ciphertext to that org's data key,
  // an unprefixed legacy string to the platform key. Neither path can return a
  // plausible-looking empty value; both throw.
  const keys = createOrgKeyStore(supabase);

  return {
    accessToken: data.encrypted_access_token
      ? await decryptForOrg(keys, nonprofitId, data.encrypted_access_token)
      : null,
    refreshToken: data.encrypted_refresh_token
      ? await decryptForOrg(keys, nonprofitId, data.encrypted_refresh_token)
      : null,
    expiresAt: data.token_expires_at ?? null,
    extra: (data.extra as Record<string, unknown>) ?? {},
  };
}

export async function deleteConnectorTokens(
  supabase: any,
  nonprofitId: string,
  provider: string,
): Promise<void> {
  const { error } = await supabase
    .from('connector_credentials')
    .delete()
    .eq('nonprofit_id', nonprofitId)
    .eq('provider', provider);
  if (error) throw new Error(`Failed to remove ${provider} credentials: ${error.message}`);
}

/**
 * True when the token is missing, or expires inside the skew window.
 *
 * The window is five minutes because a token that expires mid-sync fails halfway
 * through a paged read, and a partially written ledger is worse than a refresh
 * that was thirty seconds early.
 */
export function needsRefresh(tokens: ConnectorTokens | null, skewSeconds = 300): boolean {
  if (!tokens?.accessToken) return true;
  if (!tokens.expiresAt) return true;
  const expiry = new Date(tokens.expiresAt).getTime();
  if (!Number.isFinite(expiry)) return true;
  return expiry <= Date.now() + skewSeconds * 1000;
}
