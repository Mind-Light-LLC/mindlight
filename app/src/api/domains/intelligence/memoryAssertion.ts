import type { Database, Json } from '@/types/supabase';

/**
 * The Memory Assertion contract (build-plan 4.1).
 *
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 3 ("The atomic unit: the Memory Assertion").
 * This is the typed in-app shape of one durable memory: one claim, about one subject, from one
 * source, valid over a time window. It is the unit Mind Light stores, versions, signs, and exports,
 * and it generalises `phil_memory_entries` plus the Mission Ledger's per-field provenance into a
 * single shape.
 *
 * Row types are derived from the generated `Database` types (src/types/supabase.ts) so this contract
 * stays in lockstep with the hardened `phil_memory_entries` table (migration
 * 20260618003637_phil_memory_entries_assertion_fields.sql). The natural-language `content` is the
 * source of truth; `structured` is the typed projection; the embedding (the rebuildable cache) is
 * never part of this shape.
 *
 * This slice (4.1) lands the FOUNDATION contract + a pure row -> assertion mapper. Later slices wire
 * it into the Memory Port (4.6), the resolver (4.2), and the JSON-LD export (4.7). It does not change
 * any existing writer: the loose `Record<string, unknown>` paths in intelligenceApiPart4 keep working;
 * this contract is additive and opt-in.
 */

/** The generated row for the hardened `phil_memory_entries` table. */
export type PhilMemoryEntryRow = Database['public']['Tables']['phil_memory_entries']['Row'];

/** Who the assertion is about (org and/or user), plus the optional structured field path. */
export type MemorySubject = {
  /** Free-form scope label as persisted (`nonprofit` | `assistant` | `user` | ...). */
  scope: string;
  nonprofitId: string;
  /** Set when the assertion is about an individual user rather than the org. */
  userId: string | null;
  /** Dotted field path for verified-org-data assertions, e.g. `mission.primary_population`. */
  field: string | null;
};

/**
 * The GDPR Art.20 + trust pivot: did the org PROVIDE the fact, or did an AI INFER it.
 * Mirrors the `phil_memory_entries.provided_or_inferred` CHECK column (nullable until a writer sets it).
 */
export type ProvidedOrInferred = 'provided' | 'inferred';

/** How the assertion was obtained (the provenance method, distinct from provided-vs-inferred). */
export type MemoryMethod = 'stated' | 'extracted' | 'inferred' | 'corroborated';

export type MemoryProvenance = {
  /** Origin system / channel, e.g. `user`, `admin_edit`, `phil`, `irs_990`, `candid`, `website`, `scout`. */
  source: string | null;
  method: MemoryMethod | null;
  /** The trust + legal pivot. `null` = a writer has not labelled this assertion yet. */
  providedOrInferred: ProvidedOrInferred | null;
  /** Episodic events this assertion is grounded in (cite-or-strip). */
  evidence: string[];
  /** Who asserted it (a DID once the org identity is issued; an actor id meanwhile). */
  actor: string | null;
};

export type MemoryVerification = {
  /** Existing L0 (heuristic) .. L4 (official record) ladder. `null` when not yet graded. */
  level: string | null;
  confidence: number;
};

/**
 * Bi-temporal validity (spec section 3 `temporal`). We keep BOTH when a fact was true in the world
 * (`validFrom`/`validTo`) and when we learned it (`observedAt`/`recordedAt`). Superseding a fact sets
 * the old one's `validTo`; it is never deleted (invalidate-don't-delete). `validTo === null` = current.
 */
export type MemoryTemporal = {
  validFrom: string | null;
  validTo: string | null;
  observedAt: string | null;
  recordedAt: string | null;
};

export type MemoryLifecycle = {
  /** candidate -> active -> approved -> superseded/forgotten. */
  status: string;
  /** Id of the assertion this one supersedes, if any. */
  supersedes: string | null;
  pinned: boolean;
  expiresAt: string | null;
};

export type MemoryIntegrity = {
  /** sha256 hex digest of `content`; durable integrity + cross-system dedup key. */
  contentHash: string | null;
  /** Optional W3C VC Data Integrity proof; populated once the org DID is issued (deferred slice 4.8). */
  proof?: Json | null;
};

/** The full assertion (spec section 3). `content` is the natural-language source of truth. */
export type MemoryAssertion = {
  id: string;
  subject: MemorySubject;
  memoryType: string;
  content: string;
  structured: Json;
  provenance: MemoryProvenance;
  verification: MemoryVerification;
  temporal: MemoryTemporal;
  lifecycle: MemoryLifecycle;
  integrity: MemoryIntegrity;
  /** private | team | admins (free-form as persisted). */
  visibility: string;
};

/** Narrows an arbitrary string to `ProvidedOrInferred`, or `null` when it is neither label. */
export function asProvidedOrInferred(value: string | null | undefined): ProvidedOrInferred | null {
  return value === 'provided' || value === 'inferred' ? value : null;
}

/**
 * Pure projection from the persisted row to the assertion shape. No I/O. Used by the Memory Port and
 * the export to present the durable record in the section-3 shape without leaking column names to
 * callers. `source_refs` is normalised to a string[] of evidence ids when it is an array of refs.
 */
export function rowToMemoryAssertion(row: PhilMemoryEntryRow): MemoryAssertion {
  return {
    id: row.id,
    subject: {
      scope: row.scope,
      nonprofitId: row.nonprofit_id,
      userId: row.profile_id ?? null,
      field: null,
    },
    memoryType: row.memory_type,
    content: row.content,
    structured: row.structured_payload,
    provenance: {
      source: deriveSource(row.source_refs),
      method: null,
      providedOrInferred: asProvidedOrInferred(row.provided_or_inferred),
      evidence: deriveEvidence(row.source_refs),
      actor: row.approved_by ?? null,
    },
    verification: {
      level: null,
      confidence: row.confidence,
    },
    temporal: {
      validFrom: row.valid_from,
      validTo: row.valid_to,
      observedAt: row.observed_at,
      recordedAt: row.recorded_at,
    },
    lifecycle: {
      status: row.status,
      supersedes: row.supersedes_id ?? null,
      pinned: row.pinned,
      expiresAt: row.expires_at ?? null,
    },
    integrity: {
      contentHash: row.content_hash,
    },
    visibility: row.visibility,
  };
}

/** Reads the first `source` off the `source_refs` ref array, when present. */
function deriveSource(sourceRefs: Json): string | null {
  if (!Array.isArray(sourceRefs)) return null;
  for (const ref of sourceRefs) {
    if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
      const source = (ref as { source?: unknown }).source;
      if (typeof source === 'string') return source;
    }
  }
  return null;
}

/** Collects evidence ids from the `source_refs` array (entries with an `id`/`eventId`/`ref`). */
function deriveEvidence(sourceRefs: Json): string[] {
  if (!Array.isArray(sourceRefs)) return [];
  const ids: string[] = [];
  for (const ref of sourceRefs) {
    if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
      const candidate =
        (ref as { eventId?: unknown }).eventId ??
        (ref as { id?: unknown }).id ??
        (ref as { ref?: unknown }).ref;
      if (typeof candidate === 'string') ids.push(candidate);
    }
  }
  return ids;
}
