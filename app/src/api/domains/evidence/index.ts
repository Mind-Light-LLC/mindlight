/**
 * @module api/domains/evidence
 *
 * Resolve citation refs to the evidence rows they point at.
 *
 * This is the layer that makes a citation mean something. Before it, a ref was
 * an arbitrary string: the trust view could report a citation intact while it
 * pointed at a deleted row, another org's row, or nothing at all.
 *
 * COST: ONE QUERY PER KIND, NOT PER REF.
 *
 * A board report citing 40 outcomes and 12 donations resolves in two round
 * trips, not 52. Refs are grouped by kind and each kind is fetched with a single
 * `in (...)`. This is why `EVIDENCE_DESCRIPTORS` is a table rather than a switch:
 * the batcher iterates kinds it has never heard of.
 *
 * TENANCY IS EXPLICIT AND ALSO ENFORCED.
 *
 * Every query filters `nonprofit_id`, AND the tables carry RLS scoped by
 * `nonprofit_team` membership. The filter is not the security boundary, RLS is;
 * the filter is there so a cross-org ref comes back as an honest `not-found`
 * rather than as an empty result that a caller might read as a transient error.
 * Naming both is the composition rule in `.claude/rules/security-truth.md`: the
 * layer being leaned on gets said out loud.
 *
 * LAYERING. The kind vocabulary, the descriptor table and the row mapping live
 * HERE rather than in `@features/artifacts`, because they are data-access
 * configuration: they name tables and columns. The feature owns the VERDICT,
 * which knows nothing about tables. So `src/api` never imports a feature, and
 * the trust layer never learns a schema.
 *
 * Per the `@api` contract this never throws. A failed read resolves its refs as
 * `read-failed` rather than dropping them, because a citation nobody could
 * check must never render as one that checked out.
 */

import api from '@api/client';
import {
  descriptorColumns,
  EVIDENCE_DESCRIPTORS,
  formatEvidenceRef,
  groupRefsByKind,
  type EvidenceKind,
} from './evidenceRef';
import { toEvidenceRecord, unresolvedRecord, type EvidenceRecord } from './evidenceRecord';

/**
 * Cap on ids per kind per query.
 *
 * PostgREST puts `in (...)` in the URL, and a very long list produces a request
 * some proxies reject with a 414 that reads like an outage. Chunking keeps each
 * request bounded; the chunks run concurrently so a large document does not pay
 * for the split in latency.
 */
const IDS_PER_QUERY = 100;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Resolve one kind's ids. Never throws; a failure marks its own refs. */
async function resolveKind(
  nonprofitId: string,
  kind: EvidenceKind,
  ids: string[],
): Promise<EvidenceRecord[]> {
  const descriptor = EVIDENCE_DESCRIPTORS[kind];
  const columns = descriptorColumns(descriptor).join(', ');
  const batches = chunk(ids, IDS_PER_QUERY);

  const results = await Promise.all(
    batches.map(async (batch) => {
      const result = await api.supabase
        .from(descriptor.table)
        .select(columns)
        .eq('nonprofit_id', nonprofitId)
        .in('id', batch)
        .limit(batch.length);
      if (result.error) {
        return batch.map((id) => unresolvedRecord(formatEvidenceRef(kind, id), 'read-failed'));
      }
      // `.select()` is given a COMPUTED string here, which supabase-js cannot
      // parse at the type level, so rows arrive widened and must go through
      // `unknown`. That is a real loss: a literal select would have caught a
      // column that does not exist at compile time.
      //
      // It is unavoidable for a descriptor-driven resolver, so the check is
      // moved rather than dropped: the cell's schema attestation introspects
      // EVERY descriptor column against the live database, and a column that
      // stopped existing fails that gate. Without that, this cast would just be
      // hiding the failure the projection rule exists to catch.
      const rows = Array.isArray(result.data) ? (result.data as unknown[]) : [];
      const found = new Map<string, Record<string, unknown>>();
      for (const row of rows) {
        if (typeof row !== 'object' || row === null) continue;
        const record = row as Record<string, unknown>;
        if (typeof record.id === 'string') found.set(record.id, record);
      }
      // Every id asked about produces a record. An id with no row becomes
      // `not-found` rather than vanishing, which is the difference between "this
      // citation points at nothing" and "nobody checked".
      return batch.map((id) => {
        const ref = formatEvidenceRef(kind, id);
        const row = found.get(id);
        return row ? toEvidenceRecord(descriptor, ref, row) : unresolvedRecord(ref, 'not-found');
      });
    }),
  );

  return results.flat();
}

export const evidenceApi = {
  /**
   * Resolve every ref for one workspace.
   *
   * Returns a map keyed by the ref string, containing an entry for EVERY ref
   * asked about, including malformed ones. A caller can therefore look up any
   * citation it holds and always get an answer.
   */
  resolve: async (
    nonprofitId: string,
    refs: readonly string[],
  ): Promise<Map<string, EvidenceRecord>> => {
    const out = new Map<string, EvidenceRecord>();
    if (!nonprofitId.trim() || refs.length === 0) {
      for (const ref of refs) out.set(ref, unresolvedRecord(ref, 'malformed'));
      return out;
    }

    const { byKind, invalid } = groupRefsByKind(refs);
    for (const ref of invalid) out.set(ref, unresolvedRecord(ref, 'malformed'));

    // One request per kind (chunked), all kinds concurrently.
    const perKind = await Promise.all(
      [...byKind.entries()].map(([kind, ids]) => resolveKind(nonprofitId, kind, [...ids])),
    );
    for (const record of perKind.flat()) out.set(record.ref, record);

    return out;
  },

  /**
   * True when a ref names a real row in this workspace.
   *
   * For the editor's citation picker, so a citation cannot be attached to
   * something that does not exist. One ref, one round trip; use `resolve` for a
   * document.
   */
  exists: async (nonprofitId: string, ref: string): Promise<boolean> => {
    const resolved = await evidenceApi.resolve(nonprofitId, [ref]);
    return resolved.get(ref)?.status === 'resolved';
  },
};

export {
  EVIDENCE_KINDS,
  EVIDENCE_DESCRIPTORS,
  descriptorColumns,
  formatEvidenceRef,
  groupRefsByKind,
  isEvidenceKind,
  parseEvidenceRef,
  type EvidenceDescriptor,
  type EvidenceKind,
  type EvidenceRef,
} from './evidenceRef';
export { toEvidenceRecord, unresolvedRecord, type EvidenceRecord } from './evidenceRecord';
