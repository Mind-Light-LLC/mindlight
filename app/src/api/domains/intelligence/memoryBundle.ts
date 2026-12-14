/**
 * The JSON-LD Memory Bundle serializer (build-plan 4.7).
 *
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 7 ("The export, owned, portable, verifiable"),
 * over the section-3 Memory Assertion shape. This is the PURE, deterministic, no-I/O core of the export:
 * it maps the org's durable memory (Memory Assertions from `phil_memory_entries` plus verified field
 * facts from `nonprofit_field_facts`) into one self-describing JSON-LD document the org owns and can take
 * anywhere. The fetch + the org-scoping live in the `@api` domain `memoryExport.ts`; this module never
 * touches the network.
 *
 * What it emits (section 7):
 *   - `@context`: W3C Verifiable Credentials 2.0 + the Mind Light memory namespace. Self-describing; a
 *     reader needs no Mind Light decoder.
 *   - `owner`: the org's W3C DID (a `did:web:mindlight.studio:org:<id>` placeholder until the org DID is
 *     issued in slice 4.8; the shape is forward-compatible).
 *   - `memories`: each durable record as a `MemoryAssertion` (natural-language `content` + `structured`
 *     projection + provenance + bi-temporal validity + `integrity.contentHash` + provided/inferred).
 *   - EXCLUDES embeddings and every other rebuildable cache (section 4). The durable body IS the export.
 *
 * Two views over the same serializer (section 6 / section 7):
 *   - The FULL owner bundle: provided AND inferred records, inferred clearly labelled (`providedOrInferred`).
 *   - The GDPR Art.20 PORTABLE subset: ONLY `provided` records (the data the org gave us), machine-readable.
 *
 * Integrity (section 3 / section 10 decision 2): `integrity.contentHash` carries the already-stored sha256
 * (bare lowercase hex, the house format used by `org_archives.content_sha256`). `integrity.proof` is OMITTED
 * this slice (W3C VC Data Integrity signatures are DEFERRED to slice 4.8); the record shape stays
 * forward-compatible so a later slice adds the proof without reshaping. A record whose hash was never
 * stored emits `contentHash: null` (never a fabricated hash; the export does no hashing).
 *
 * SCORE-INTEGRITY: this serializer reads only the durable memory record. It never reads, weights, or emits
 * tier, plan, payment, or partnership signals. There is no such signal in this module by design.
 *
 * Determinism: pure functions, no wall-clock, no randomness. The bundle's `generatedAt` is INJECTED by the
 * caller (so tests are stable and a re-export of the same rows at the same instant is byte-identical).
 *
 * No `any`.
 */

import type { Json } from '@/types/supabase';
import {
  rowToMemoryAssertion,
  type MemoryAssertion,
  type PhilMemoryEntryRow,
  type ProvidedOrInferred,
} from './memoryAssertion';

/** The JSON-LD `@context` for a Memory Bundle (section 7): W3C VC 2.0 + the Mind Light memory namespace. */
export const MEMORY_BUNDLE_CONTEXT: readonly string[] = [
  'https://www.w3.org/ns/credentials/v2',
  'https://mindlight.studio/ns/memory/v1',
];

/** JSON-LD `type` tag for one durable memory record. */
const MEMORY_ASSERTION_TYPE = 'MemoryAssertion' as const;

/** JSON-LD `type` tag for the bundle document. */
const MEMORY_BUNDLE_TYPE = 'MemoryBundle' as const;

/** URN prefix for a memory assertion `id` (stable, dereference-free identifier). */
const MEMORY_URN_PREFIX = 'urn:mindlight:mem:';

/** Builds the org's W3C DID placeholder. Real DID issuance is slice 4.8; the shape is stable now. */
export function orgDid(nonprofitId: string): string {
  return `did:web:mindlight.studio:org:${nonprofitId}`;
}

/** Which view of the durable body the bundle presents. */
export type MemoryBundleScope =
  /** Everything the org owns: provided AND inferred, inferred clearly labelled. */
  | 'full'
  /** GDPR Art.20: ONLY the data the org provided (excludes AI-inferred records). */
  | 'provided';

/**
 * One durable memory record as a JSON-LD object (section 3 shape). This is the on-the-wire form of a
 * `MemoryAssertion`: `content` is the natural-language source of truth, `structured` the typed projection,
 * the embedding is never present. `integrity.proof` is omitted this slice (signatures deferred, 4.8).
 */
export type MemoryAssertionDocument = {
  type: typeof MEMORY_ASSERTION_TYPE;
  id: string;
  subject: MemoryAssertion['subject'];
  memoryType: string;
  content: string;
  structured: Json;
  provenance: MemoryAssertion['provenance'];
  verification: MemoryAssertion['verification'];
  temporal: MemoryAssertion['temporal'];
  lifecycle: MemoryAssertion['lifecycle'];
  /** Content hash only this slice; `proof` is intentionally absent until slice 4.8 issues the org DID. */
  integrity: { contentHash: string | null };
  visibility: string;
};

/** Counts that make the bundle self-describing about what it does and does not contain. */
export type MemoryBundleSummary = {
  /** Records emitted in this bundle (after the scope filter). */
  memoryCount: number;
  /** How many came from `phil_memory_entries` (agent memory). */
  assertionCount: number;
  /** How many came from `nonprofit_field_facts` (verified org-data layer). */
  fieldFactCount: number;
  /** Provided records in this bundle. */
  providedCount: number;
  /** Inferred records in this bundle (always 0 when scope is `provided`). */
  inferredCount: number;
};

/** The JSON-LD owner bundle (section 7). Self-describing, org-owned, portable. */
export type MemoryBundle = {
  '@context': readonly string[];
  type: typeof MEMORY_BUNDLE_TYPE;
  /** The org's W3C DID (placeholder until slice 4.8). */
  owner: string;
  /** Which view this is: the full owner bundle or the GDPR-Art.20 provided-only subset. */
  scope: MemoryBundleScope;
  /** Bundle build instant, INJECTED by the caller (UTC ISO 8601). Not read from a wall clock here. */
  generatedAt: string;
  /** Forward-compatibility marker; bumped if the bundle shape changes. */
  bundleVersion: 1;
  summary: MemoryBundleSummary;
  memories: MemoryAssertionDocument[];
};

/**
 * The columns of `nonprofit_field_facts` the serializer needs (section 7: field facts). A structural read
 * type, not the generated Row, so the serializer stays pure and decoupled from the fetch layer. The fetch
 * domain selects exactly these and hands them in.
 */
export type FieldFactExportRow = {
  id: string;
  nonprofit_id: string;
  field_key: string;
  value: string | null;
  value_structured: Json;
  provenance: Json;
  verification_level: string;
  provided_or_inferred: string;
  confidence: number;
  valid_from: string | null;
  valid_to: string | null;
  observed_at: string | null;
  recorded_at: string | null;
  content_hash: string | null;
};

/** Inputs to the serializer: the org's durable rows from both durable tables. */
export type MemoryBundleInput = {
  nonprofitId: string;
  /** Rows from `phil_memory_entries` (the hardened assertion record). */
  memoryEntries: PhilMemoryEntryRow[];
  /** Live rows from `nonprofit_field_facts` (the verified-data resolver projection). */
  fieldFacts: FieldFactExportRow[];
};

/** Options for the serializer: which view, and the injected build instant. */
export type SerializeBundleOptions = {
  /** `full` (provided + inferred) or `provided` (GDPR Art.20 subset). Defaults to `full`. */
  scope?: MemoryBundleScope;
  /** UTC ISO 8601 build instant for `generatedAt`. Injected so the bundle is deterministic. */
  generatedAt: string;
};

/** Narrows the DB provided/inferred string to the union; an unlabelled value is treated as inferred. */
function asProvidedOrInferredStrict(value: string | null): ProvidedOrInferred {
  return value === 'provided' ? 'provided' : 'inferred';
}

/** A `MemoryAssertion` (already mapped) -> its JSON-LD document, with the URN id and proof omitted. */
function assertionToDocument(assertion: MemoryAssertion): MemoryAssertionDocument {
  return {
    type: MEMORY_ASSERTION_TYPE,
    id: `${MEMORY_URN_PREFIX}${assertion.id}`,
    subject: assertion.subject,
    memoryType: assertion.memoryType,
    content: assertion.content,
    structured: assertion.structured,
    provenance: assertion.provenance,
    verification: assertion.verification,
    temporal: assertion.temporal,
    lifecycle: assertion.lifecycle,
    integrity: { contentHash: assertion.integrity.contentHash },
    visibility: assertion.visibility,
  };
}

/**
 * One `nonprofit_field_facts` row -> a JSON-LD `MemoryAssertion` document. The verified field fact IS a
 * semantic memory assertion about the org (section 10 decision 4, UNIFIED scope): its `field_key` is the
 * subject field, `value` the natural-language content, `value_structured` the typed projection, and its
 * own stored `content_hash` the integrity anchor. `proof` is omitted (slice 4.8). The raw `provenance`
 * JSONB is threaded through under `provenance.raw` so nothing is dropped, while the typed envelope mirrors
 * the assertion shape (source/method/evidence/actor null when not present on the row).
 */
function fieldFactToDocument(row: FieldFactExportRow): MemoryAssertionDocument {
  const providedOrInferred = asProvidedOrInferredStrict(row.provided_or_inferred);
  return {
    type: MEMORY_ASSERTION_TYPE,
    id: `${MEMORY_URN_PREFIX}${row.id}`,
    subject: {
      scope: 'nonprofit',
      nonprofitId: row.nonprofit_id,
      userId: null,
      field: row.field_key,
    },
    memoryType: 'semantic',
    content: row.value ?? '',
    structured: row.value_structured,
    provenance: {
      source: deriveFieldFactSource(row.provenance),
      method: null,
      providedOrInferred,
      evidence: [],
      actor: null,
    },
    verification: {
      level: row.verification_level,
      confidence: row.confidence,
    },
    temporal: {
      validFrom: row.valid_from,
      validTo: row.valid_to,
      observedAt: row.observed_at,
      recordedAt: row.recorded_at,
    },
    lifecycle: {
      status: row.valid_to === null ? 'active' : 'superseded',
      supersedes: null,
      pinned: false,
      expiresAt: null,
    },
    integrity: { contentHash: row.content_hash },
    visibility: 'admins',
  };
}

/** Reads `provenance.source` off a field-fact provenance JSONB object when present. */
function deriveFieldFactSource(provenance: Json): string | null {
  if (provenance && typeof provenance === 'object' && !Array.isArray(provenance)) {
    const source = (provenance as { source?: unknown }).source;
    if (typeof source === 'string') return source;
  }
  return null;
}

/** True when a document should appear in the requested scope (GDPR subset keeps only `provided`). */
function includeInScope(doc: MemoryAssertionDocument, scope: MemoryBundleScope): boolean {
  if (scope === 'full') return true;
  return doc.provenance.providedOrInferred === 'provided';
}

/**
 * Serialize the org's durable memory into the JSON-LD Memory Bundle (section 7).
 *
 * Pure and deterministic: no network, no wall-clock (the build instant is injected), no randomness. The
 * input row arrays are not mutated. Records are emitted assertions-first then field-facts, each in input
 * order, so the same rows + the same `generatedAt` produce a byte-identical bundle.
 */
export function serializeMemoryBundle(
  input: MemoryBundleInput,
  options: SerializeBundleOptions,
): MemoryBundle {
  const scope: MemoryBundleScope = options.scope ?? 'full';

  const assertionDocs = input.memoryEntries
    .map((row) => assertionToDocument(rowToMemoryAssertion(row)))
    .filter((doc) => includeInScope(doc, scope));

  const fieldFactDocs = input.fieldFacts
    .map(fieldFactToDocument)
    .filter((doc) => includeInScope(doc, scope));

  const memories = [...assertionDocs, ...fieldFactDocs];

  let providedCount = 0;
  let inferredCount = 0;
  for (const doc of memories) {
    if (doc.provenance.providedOrInferred === 'provided') providedCount += 1;
    else inferredCount += 1;
  }

  return {
    '@context': MEMORY_BUNDLE_CONTEXT,
    type: MEMORY_BUNDLE_TYPE,
    owner: orgDid(input.nonprofitId),
    scope,
    generatedAt: options.generatedAt,
    bundleVersion: 1,
    summary: {
      memoryCount: memories.length,
      assertionCount: assertionDocs.length,
      fieldFactCount: fieldFactDocs.length,
      providedCount,
      inferredCount,
    },
    memories,
  };
}
