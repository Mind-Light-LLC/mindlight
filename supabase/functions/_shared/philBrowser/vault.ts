/**
 * The portal sign-in from the connector vault (cell G4). Edge / Deno.
 *
 * `phil_browser_sites.credential_ref` is an `integration_connectors.id` (the
 * vault item id the Integrations vault shows). The secret is the matching
 * `connector_credentials` row for the same org, whose `extra` bag holds
 * `username` and `password`, each encrypted (org envelope key, or the legacy
 * platform key) the way `BaseAdapter.saveCredentials` writes API keys today.
 *
 * Fails closed to `credential_unavailable` when the item is another org's, is
 * switched off, names a host that is not on the portal, or will not decrypt.
 * Returns the plaintext to one caller (the runner request) and nothing else:
 * no log line, error or return value here ever carries it.
 *
 * NOT YET: the vault has no portal credential type or form, so no org can
 * store one through the product today (follow-up, with the access scope beyond
 * read_only that draft mode needs). No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { decryptForOrg } from '../orgEnvelopeCrypto.ts';
import { createOrgKeyStore } from '../orgEnvelopeStore.ts';
import type { CredentialResult } from './deps.ts';
import { isRecord } from './guards.ts';
import type { PortalRow } from './types.ts';

const UNAVAILABLE: CredentialResult = { ok: false, code: 'credential_unavailable' };

type Decrypt = (nonprofitId: string, ciphertext: string) => Promise<string>;

/** The host an item is pinned to, when its metadata names one. */
function pinnedHost(meta: unknown): string | null {
  if (!isRecord(meta)) return null;
  const raw = meta.allowed_host ?? meta.allowedHost;
  return typeof raw === 'string' && raw.trim() ? raw.trim().toLowerCase() : null;
}

export function createVaultCredentialResolver(db: SupabaseClient, decrypt?: Decrypt) {
  const keys = createOrgKeyStore(db);
  const open: Decrypt = decrypt ?? ((np, c) => decryptForOrg(keys, np, c));
  return async (input: {
    nonprofitId: string;
    credentialRef: string;
    portal: PortalRow;
  }): Promise<CredentialResult> => {
    const item = await db
      .from('integration_connectors')
      .select('id, nonprofit_id, is_enabled, account_metadata')
      .eq('id', input.credentialRef)
      .eq('nonprofit_id', input.nonprofitId)
      .maybeSingle();
    if (item.error)
      throw new Error(`integration_connectors read failed: ${item.error.code ?? 'unknown'}`);
    if (!isRecord(item.data) || item.data.is_enabled !== true) return UNAVAILABLE;
    const host = pinnedHost(item.data.account_metadata);
    if (host !== null && !input.portal.domains.includes(host)) return UNAVAILABLE;

    const secret = await db
      .from('connector_credentials')
      .select('extra')
      .eq('connector_id', input.credentialRef)
      .eq('nonprofit_id', input.nonprofitId)
      .is('deleted_at', null)
      .maybeSingle();
    if (secret.error) {
      throw new Error(`connector_credentials read failed: ${secret.error.code ?? 'unknown'}`);
    }
    const extra = isRecord(secret.data) ? secret.data.extra : null;
    if (!isRecord(extra)) return UNAVAILABLE;
    const { username: u, password: p } = extra;
    if (typeof u !== 'string' || typeof p !== 'string' || !u || !p) return UNAVAILABLE;
    try {
      const username = await open(input.nonprofitId, u);
      const password = await open(input.nonprofitId, p);
      if (!username || !password) return UNAVAILABLE;
      return { ok: true, credential: { username, password } };
    } catch {
      // The decrypt error is dropped whole: its text is never logged or returned.
      return UNAVAILABLE;
    }
  };
}
