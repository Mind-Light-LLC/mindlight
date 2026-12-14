/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MEMORY EXPORT API  -  the portable JSON-LD owner bundle (build-plan 4.7)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Lets an org export its OWNED, durable memory as one verifiable JSON-LD Memory Bundle. Spec:
 * docs/engineering/MEMORY_ARCHITECTURE.md section 7 ("The export"), over the section-3 Memory Assertion
 * shape and section 10 decision 4 (UNIFIED scope: Phil's agent memory AND the verified org-data layer are
 * the same exportable substrate). This domain is the FETCH + the org-scoping; the pure, deterministic
 * serializer lives in `intelligence/memoryBundle.ts`.
 *
 * PLACEMENT (why `@api`, not a service-role Edge function): both durable tables are MEMBER-READABLE under
 * RLS from the browser client. `phil_memory_entries` has the visibility-aware "Team can read phil memory
 * entries" SELECT policy (membership via `nonprofit_team`); `nonprofit_field_facts` has the member-scoped
 * `nonprofit_field_facts_select` policy (membership via `_internal.is_member_of_tenant`, i.e.
 * `nonprofit_team` UNION `nonprofit_admins`). So a logged-in member reading their OWN org's rows is exactly
 * what RLS already grants. We do NOT loosen RLS and we do NOT add a service-role reader: the member's RLS
 * view IS the org-owned data they are entitled to export. This mirrors the sibling 4.2 read path
 * (`verifiedDataApi.resolveFieldFactForField`).
 *
 * SCOPING / TENANCY: every read is `.eq('nonprofit_id', nonprofitId)` with RLS underneath, so one org can
 * never read another org's memory. The caller passes the org id; RLS rejects any org the member is not a
 * team-member / admin of (an empty result, never a leak). The two bundle views (full owner bundle vs the
 * GDPR Art.20 provided-only subset) are applied by the serializer, not the query.
 *
 * RLS NUANCE worth knowing (honest framing, not a bug): a NON-admin member's RLS view of
 * `phil_memory_entries` omits `admins`-visibility rows and other users' `private` rows, and the field-fact
 * read returns only LIVE winners (`valid_to IS NULL`). So the browser export is "everything THIS member is
 * entitled to see, now". A future full-history, all-visibility org export (every superseded revision, every
 * admins-only row regardless of the caller) is a service-role Edge exporter writing into `org_archives` +
 * the `org-exports` bucket - the DOCUMENTED follow-up seam (section 7 delivery). That broader export is out
 * of scope for this slice; this domain ships the member-scoped, on-demand bundle.
 *
 * SCORE-INTEGRITY: nothing here reads tier, plan, payment, or partnership signals. The export is the org's
 * durable memory, unweighted by any commercial signal.
 *
 * Usage:
 *   import { memoryExportApi } from '@/api';
 *   const { data, error } = await memoryExportApi.exportMemoryBundle({
 *     nonprofitId,
 *     scope: 'provided',          // 'full' (default) or 'provided' (GDPR Art.20 subset)
 *   });
 *   // data is the JSON-LD MemoryBundle; serialize to a file / hand to the org.
 *
 * No `any`.
 */

import api from '@api/client';
import type { Database } from '@/types/supabase';
import {
  serializeMemoryBundle,
  type FieldFactExportRow,
  type MemoryBundle,
  type MemoryBundleScope,
} from './intelligence/memoryBundle';

export type {
  MemoryBundle,
  MemoryBundleScope,
  MemoryBundleSummary,
  MemoryAssertionDocument,
} from './intelligence/memoryBundle';
export { MEMORY_BUNDLE_CONTEXT, orgDid } from './intelligence/memoryBundle';

/** Standard `{ data, error }` envelope used across the API surface. */
type ApiResult<T> = { data: T; error: null } | { data: null; error: unknown };

/** The generated row for the hardened `phil_memory_entries` table (the assertion record). */
type PhilMemoryEntryRow = Database['public']['Tables']['phil_memory_entries']['Row'];

/** Input to an on-demand memory export. */
export type ExportMemoryBundleInput = {
  nonprofitId: string;
  /** `full` (provided + inferred, the default) or `provided` (the GDPR Art.20 portable subset). */
  scope?: MemoryBundleScope;
  /**
   * Build instant for the bundle's `generatedAt`. Injectable so callers and tests are deterministic;
   * defaults to wall-clock UTC ISO 8601 in production.
   */
  generatedAt?: string;
};

/**
 * The `nonprofit_field_facts` columns the serializer needs (section 7: verified field facts). Selecting an
 * explicit list keeps the over-the-wire payload tight and matches the `FieldFactExportRow` read shape.
 */
const FIELD_FACT_COLUMNS =
  'id, nonprofit_id, field_key, value, value_structured, provenance, verification_level, provided_or_inferred, confidence, valid_from, valid_to, observed_at, recorded_at, content_hash' as const;

/**
 * Read the org's durable memory (both tables, RLS-scoped to the member's entitlement) and serialize it into
 * the JSON-LD owner bundle. The two reads run concurrently; either error short-circuits to `{ data: null }`.
 * Live field-fact winners only (`valid_to IS NULL`), matching the resolver projection invariant.
 */
async function exportMemoryBundle(
  input: ExportMemoryBundleInput,
): Promise<ApiResult<MemoryBundle>> {
  const { nonprofitId } = input;
  if (!nonprofitId) return { data: null, error: new Error('nonprofitId is required') };

  const scope: MemoryBundleScope = input.scope ?? 'full';
  const generatedAt = input.generatedAt ?? new Date().toISOString();

  const [entriesResult, factsResult] = await Promise.all([
    api.supabase
      .from('phil_memory_entries')
      .select('*')
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: true }),
    api.supabase
      .from('nonprofit_field_facts')
      .select(FIELD_FACT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('valid_to', null)
      .order('field_key', { ascending: true }),
  ]);

  if (entriesResult.error) return { data: null, error: entriesResult.error };
  if (factsResult.error) return { data: null, error: factsResult.error };

  const memoryEntries = (entriesResult.data ?? []) as PhilMemoryEntryRow[];
  const fieldFacts = (factsResult.data ?? []) as FieldFactExportRow[];

  const bundle = serializeMemoryBundle(
    { nonprofitId, memoryEntries, fieldFacts },
    { scope, generatedAt },
  );

  return { data: bundle, error: null };
}

/**
 * Public memory-export surface. Reads the org's durable memory under RLS (member-scoped; nothing here reads
 * tier / payment / partnership) and returns the JSON-LD Memory Bundle. The full-history, all-visibility
 * archive export is a deferred service-role Edge seam (see the header note).
 */
export const memoryExportApi = {
  /** Export the org's durable memory as a JSON-LD owner bundle (full, or the GDPR Art.20 subset). */
  exportMemoryBundle,
};

export { exportMemoryBundle };
