/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

import type { OrgDataKeyRow, OrgKeyStore } from './orgEnvelopeCrypto.ts';

/**
 * The only layer that reads or writes public.org_data_keys.
 *
 * Why it is a separate file from orgEnvelopeCrypto.ts. The crypto has to be
 * provable without a database, so it takes an OrgKeyStore and never a client;
 * this file is the one real implementation, the same split account-erasure uses
 * between erasurePlan.ts and erasureStore.ts. Anything that needs a database to
 * exercise it is a gap in the tests, not a gap here.
 *
 * What a reader must NOT assume:
 *
 * - **That this can be reached from the browser.** org_data_keys has RLS on and
 *   no policy, and anon and authenticated are revoked, so this only works under
 *   the service role. That is the point: a browser readable wrapped key turns one
 *   platform key leak into a total compromise.
 * - **That the upsert here merges.** `ignoreDuplicates: true` is Postgrest's
 *   `on conflict do nothing`, chosen so a concurrent first use cannot overwrite
 *   the winner's data key and orphan whatever was already sealed under it. A
 *   merging upsert in this position is a silent data loss bug.
 * - **That a destroyed row is gone.** Destruction is an update that nulls the key
 *   material and stamps destroyed_at. The row stays, because remembering that a
 *   key existed is the audit trail that makes a cryptographic erasure claim
 *   checkable later.
 */

// The table name is written as a LITERAL at every call site on purpose: the
// schema-truth scanner is blind to `.from(CONSTANT)`, so hoisting it to a const
// would hide this module's only database dependency from the gate that proves it.
const COLUMNS = 'key_version, wrapped_dek, algorithm, destroyed_at';

interface RawKeyRow {
  key_version: number;
  wrapped_dek: string | null;
  algorithm: string | null;
  destroyed_at: string | null;
}

function toRow(raw: RawKeyRow): OrgDataKeyRow {
  return {
    keyVersion: Number(raw.key_version),
    wrappedDek: raw.wrapped_dek,
    // The column is NOT NULL with a default; the coalesce is only so a malformed
    // row surfaces as an algorithm mismatch rather than a TypeError.
    algorithm: raw.algorithm ?? '',
    destroyedAt: raw.destroyed_at,
  };
}

export function createOrgKeyStore(service: SupabaseClient): OrgKeyStore {
  return {
    async latestKey(nonprofitId) {
      const { data, error } = await service
        .from('org_data_keys')
        .select(COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('key_version', { ascending: false })
        .limit(1)
        .maybeSingle();
      // Thrown, never swallowed. A read failure that returned null would look
      // like "this org has no key" and mint a second one over live data.
      if (error) throw new Error(`Failed to read data key for ${nonprofitId}: ${error.message}`);
      return data ? toRow(data as RawKeyRow) : null;
    },

    async keyAtVersion(nonprofitId, keyVersion) {
      const { data, error } = await service
        .from('org_data_keys')
        .select(COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .eq('key_version', keyVersion)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) {
        throw new Error(
          `Failed to read data key v${keyVersion} for ${nonprofitId}: ${error.message}`,
        );
      }
      return data ? toRow(data as RawKeyRow) : null;
    },

    async insertKeyIfAbsent(nonprofitId, key) {
      const { error } = await service.from('org_data_keys').upsert(
        {
          nonprofit_id: nonprofitId,
          // NOT NULL with no default, per the row contract. Set here, once, so no
          // caller can forget it.
          tenant_id: nonprofitId,
          key_version: key.keyVersion,
          wrapped_dek: key.wrappedDek,
          algorithm: key.algorithm,
        },
        { onConflict: 'nonprofit_id,key_version', ignoreDuplicates: true },
      );
      if (error) throw new Error(`Failed to mint data key for ${nonprofitId}: ${error.message}`);
    },

    async destroyKeys(nonprofitId) {
      const { count, error } = await service
        .from('org_data_keys')
        .update({ destroyed_at: new Date().toISOString(), wrapped_dek: null }, { count: 'exact' })
        .eq('nonprofit_id', nonprofitId)
        .is('destroyed_at', null);
      if (error)
        throw new Error(`Failed to destroy data keys for ${nonprofitId}: ${error.message}`);
      return count ?? 0;
    },
  };
}
