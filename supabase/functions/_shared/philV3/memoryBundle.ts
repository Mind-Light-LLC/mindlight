/**
 * Phil Memory Bundle: the owned, portable, verifiable JSON-LD export (Edge / Deno
 * runtime). Build-plan 4.x (the owner export slice).
 *
 * The DURABLE memory substrate (`phil_memory_entries`, hardened in 4.1) is the org's
 * source of truth. This module turns it into a Memory Bundle: one self-describing
 * JSON-LD document the org owns and can take anywhere, exactly per the FOUNDER-APPROVED
 * shapes in `docs/engineering/MEMORY_ARCHITECTURE.md` section 3 (the per-memory Memory
 * Assertion) and section 7 (the owner bundle envelope).
 *
 * This file is PURE: no I/O, no DB, no provider, no clock. The bundle builder is
 * deterministic (the `generatedAt` timestamp is passed in by the caller), so the
 * assembly is fully testable with no live anything. The I/O seam (the read over the
 * substrate) lives in the phil Memory Port (`phil/lib/memoryExport.ts`), which
 * calls `mapRowToAssertion` per row and then `buildMemoryBundle`.
 *
 * Two scopes (section 7):
 *   - `full`       : the full owner bundle (every durable memory; inferred clearly
 *                    labelled via `provenance.providedOrInferred`).
 *   - `gdpr_art20` : the GDPR Art.20 portable subset, which is PROVIDED data only.
 *                    Inferred memories are excluded from this subset (they remain in the
 *                    full bundle), per the section-3 design note: "Inferred memories are
 *                    labeled and are excluded from the GDPR-Art.20 portable subset (but
 *                    still exported in the full owner bundle, clearly marked)."
 *
 * NOT in this slice (deferred, by design):
 *   - `integrity.proof` (W3C VC Data Integrity signatures): omitted until the org DID is
 *     issued and signing lands (MEMORY_ARCHITECTURE.md slice 4.8). The shape is
 *     forward-compatible so we can add `proof` later without reshaping. `integrity` here
 *     carries the `contentHash` only.
 *   - the storage / `org_archives` / `org-exports`-bucket delivery and an authenticated
 *     HTTP/MCP surface (a separate, explicit follow-up).
 *
 * No `any`. No em dashes. Strict mode.
 */

import { readString } from './skills/assist.io.ts';
import {
  computeBundleManifest,
  type MemoryBundleManifest,
  type MemoryExportOmission,
  type MemoryManifestInput,
} from './memoryManifest.ts';

// ─── JSON-LD context constants (section 7) ────────────────────────────────────

/** The W3C Verifiable Credentials 2.0 context (forward-compatible with VC signing). */
const VC_CONTEXT = 'https://www.w3.org/ns/credentials/v2' as const;

/** The Mind Light memory vocabulary context (self-describing; no ML decoder needed). */
const MINDLIGHT_MEMORY_CONTEXT = 'https://mindlight.studio/ns/memory/v1' as const;

/** The two-element JSON-LD `@context` array both the assertion and the bundle carry. */
const MEMORY_JSONLD_CONTEXT = [VC_CONTEXT, MINDLIGHT_MEMORY_CONTEXT] as const;

// ─── Closed unions the section-3 example enumerates ───────────────────────────

/** Subject scope (the row's `scope`; section 3 `subject.scope`). */
export type MemorySubjectScope = 'nonprofit' | 'user' | 'task' | 'assistant';

/** Memory kind (section 3 `memoryType`; the durable subset of the table's check set). */
export type MemoryAssertionType = 'working' | 'episodic' | 'semantic' | 'procedural';

/** How the fact was obtained (section 3 `provenance.method`). */
export type MemoryProvenanceMethod = 'stated' | 'extracted' | 'inferred' | 'corroborated';

/** The GDPR Art.20 + trust pivot (section 3 `provenance.providedOrInferred`). */
export type ProvidedOrInferred = 'provided' | 'inferred';

/** The lifecycle status carried into `lifecycle.status` (section 3). */
export type MemoryLifecycleStatus =
  'candidate' | 'active' | 'approved' | 'forgotten' | 'superseded';

/** The visibility label (section 3 `visibility`). */
export type MemoryVisibility = 'private' | 'team' | 'admins';

// ─── The per-memory JSON-LD object (section 3) ────────────────────────────────

/**
 * The subject of the assertion: what (and whose) this claim is about. `userId` is
 * null for org-scoped memories; `field` is the optional Mission-Ledger-style field
 * key when the memory is a typed field fact.
 */
export interface MemoryAssertionSubject {
  scope: MemorySubjectScope;
  nonprofitId: string;
  userId: string | null;
  field: string | null;
}

/**
 * The provenance block: where the claim came from, how, who asserted it, and the
 * provided-vs-inferred label that drives the portable subset and survivorship
 * precedence. `evidence` lists the episodic events this is grounded in (cite-or-strip).
 */
export interface MemoryAssertionProvenance {
  source: string;
  method: MemoryProvenanceMethod;
  providedOrInferred: ProvidedOrInferred;
  evidence: string[];
  actor: string;
  sourceSystem: string;
  sourceRecordId: string | null;
}

/** The existing verification ladder (L0 heuristic .. L4 official record) + confidence. */
export interface MemoryAssertionVerification {
  level: string | null;
  confidence: number | null;
}

/**
 * Bi-temporal validity (section 3 `temporal`): BOTH when the fact is true in the world
 * (`validFrom` / `validTo`, open `validTo` = current) and when we learned it
 * (`observedAt` = when the source stated it, `recordedAt` = when we ingested it).
 */
export interface MemoryAssertionTemporal {
  validFrom: string | null;
  validTo: string | null;
  observedAt: string | null;
  recordedAt: string | null;
}

/** Lifecycle (section 3): status, the superseded assertion id, pin, and expiry. */
export interface MemoryAssertionLifecycle {
  status: MemoryLifecycleStatus;
  supersedes: string | null;
  pinned: boolean;
  expiresAt: string | null;
}

/**
 * Integrity (section 3): the durable content hash now; the optional W3C VC Data
 * Integrity `proof` is DEFERRED to the signing slice (4.8) and is OMITTED here, so the
 * `proof` key is absent on every assertion this slice emits. The interface keeps it
 * optional so adding it later is non-breaking.
 */
export interface MemoryAssertionIntegrity {
  contentHash: string | null;
  proof?: Record<string, unknown>;
}

/**
 * One durable memory as a JSON-LD Memory Assertion, EXACTLY per the section-3 example.
 * `content` (natural language) is the source of truth; `structured` is the typed
 * projection. The embedding is a rebuildable cache and is never part of this shape.
 */
export interface MemoryAssertionJsonLd {
  '@context': typeof MEMORY_JSONLD_CONTEXT;
  type: ['MemoryAssertion'];
  id: string;
  subject: MemoryAssertionSubject;
  memoryType: MemoryAssertionType;
  content: string;
  structured: Record<string, unknown>;
  provenance: MemoryAssertionProvenance;
  verification: MemoryAssertionVerification;
  temporal: MemoryAssertionTemporal;
  lifecycle: MemoryAssertionLifecycle;
  integrity: MemoryAssertionIntegrity;
  visibility: MemoryVisibility;
}

// ─── The owner-bundle envelope (section 7) ────────────────────────────────────

/**
 * The two export scopes: the full owner bundle, and the GDPR Art.20 machine-readable
 * portable subset (provided data only).
 */
export type MemoryExportScope = 'full' | 'gdpr_art20';

/**
 * The pure builder options. `nonprofitId` is the already-membership-verified org the
 * bundle is for; `generatedAt` is supplied by the caller (kept out of the builder so the
 * assembly is deterministic and testable).
 */
export interface MemoryExportOptions {
  scope: MemoryExportScope;
  nonprofitId: string;
  generatedAt: string;
}

/**
 * The Memory Bundle: one JSON-LD document the org owns and can take anywhere (section 7).
 * It carries the full durable memory body (unlike Letta's `.af`, the corpus IS the
 * export) and EXCLUDES embeddings (a rebuildable cache). No `proof` this slice
 * (signatures deferred). `manifest` (GR-B5a) is the completeness receipt: rows read,
 * per-type counts, the SHA-256 checksum over the canonical serialization of `memories`,
 * and every declared omission. A bundle without an accounted-for delta between
 * `rowsRead` and `memoryCount` cannot be assembled.
 */
export interface MemoryBundle {
  '@context': typeof MEMORY_JSONLD_CONTEXT;
  type: ['MemoryBundle'];
  id: string;
  issuer: string;
  scope: MemoryExportScope;
  generatedAt: string;
  memoryCount: number;
  memories: MemoryAssertionJsonLd[];
  manifest: MemoryBundleManifest;
}

// ─── Pure helpers (defensive reads; never throw on a malformed row) ───────────

/** Read a nullable string column: a non-empty string, else null (never throws). */
function readNullableString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Read a numeric column (numeric(4,2) arrives as number or string): a finite number, else null. */
function readNullableNumber(row: Record<string, unknown>, key: string): number | null {
  const value = row[key];
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Read a boolean column, defaulting to false for a non-boolean value (never throws). */
function readBoolean(row: Record<string, unknown>, key: string): boolean {
  return row[key] === true;
}

/** Read a jsonb object column to a plain record, defaulting to `{}` for anything else. */
function readObject(row: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = row[key];
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

/** The org DID urn the row's assertions are owned/asserted by (section 3 `actor`). */
export function orgDid(nonprofitId: string): string {
  return `did:web:mindlight.studio:org:${nonprofitId}`;
}

/** Map the row's `provided_or_inferred` to the closed union, conservatively. */
function readProvidedOrInferred(row: Record<string, unknown>): ProvidedOrInferred {
  // The column is nullable on purpose (a writer that did not label the row). The
  // assertion-hardening migration's own backfill defaults an unlabelled / AI-signal row
  // to 'inferred' (never over-claim 'provided'); we mirror that here so a NULL or any
  // non-'provided' value resolves to 'inferred'. This keeps an unlabelled memory OUT of
  // the GDPR Art.20 portable subset, which is the safe, honest choice.
  return readString(row, 'provided_or_inferred') === 'provided' ? 'provided' : 'inferred';
}

/** Map the row's `memory_type` to the durable JSON-LD union (defaults to 'semantic'). */
function readMemoryType(row: Record<string, unknown>): MemoryAssertionType {
  const value = readString(row, 'memory_type');
  if (value === 'working' || value === 'episodic' || value === 'procedural') return value;
  // 'semantic' is the durable default; the table's non-durable kinds ('short_term',
  // 'org', or an unexpected value) collapse to 'semantic' for the export shape.
  return 'semantic';
}

/** Map the row's `scope` to the subject scope union (defaults to 'nonprofit'). */
function readSubjectScope(row: Record<string, unknown>): MemorySubjectScope {
  const value = readString(row, 'scope');
  if (value === 'user' || value === 'task' || value === 'assistant') return value;
  return 'nonprofit';
}

/** Map the row's `status` to the lifecycle status union (defaults to 'active'). */
function readLifecycleStatus(row: Record<string, unknown>): MemoryLifecycleStatus {
  const value = readString(row, 'status');
  if (
    value === 'candidate' ||
    value === 'approved' ||
    value === 'forgotten' ||
    value === 'superseded'
  ) {
    return value;
  }
  return 'active';
}

/** Map the row's `visibility` to the visibility union (defaults to 'team'). */
function readVisibility(row: Record<string, unknown>): MemoryVisibility {
  const value = readString(row, 'visibility');
  if (value === 'private' || value === 'admins') return value;
  return 'team';
}

/** The verification level, if the row carries one (the substrate has no column yet; null). */
function readVerificationLevel(row: Record<string, unknown>): string | null {
  return readNullableString(row, 'verification_level');
}

/**
 * Map ONE `phil_memory_entries` row to a JSON-LD Memory Assertion (section 3). PURE and
 * DEFENSIVE: every column is read through a helper that defaults rather than throws, so a
 * malformed row yields a well-formed (if sparse) assertion rather than crashing the
 * export. The caller (the Memory Port) drops rows it considers unexportable upstream; a
 * row reaching here always produces an assertion. `proof` is intentionally absent
 * (signatures deferred to 4.8).
 *
 *   - `id`        : `urn:mindlight:mem:<id>`.
 *   - `actor`     : the org DID (`did:web:mindlight.studio:org:<nonprofitId>`); the org
 *     owns and asserts its own memory.
 *   - `structured`: the row's `structured_payload` jsonb (the table's column name), else `{}`.
 *   - bi-temporal : `valid_from` / `valid_to` / `observed_at` / `recorded_at`.
 *   - integrity   : `content_hash` only.
 */
export function mapRowToAssertion(
  row: Record<string, unknown>,
  nonprofitId: string,
): MemoryAssertionJsonLd {
  const actor = orgDid(nonprofitId);
  return {
    '@context': MEMORY_JSONLD_CONTEXT,
    type: ['MemoryAssertion'],
    id: `urn:mindlight:mem:${readString(row, 'id')}`,
    subject: {
      scope: readSubjectScope(row),
      nonprofitId,
      userId: readNullableString(row, 'profile_id'),
      field: readNullableString(row, 'field_key'),
    },
    memoryType: readMemoryType(row),
    content: readString(row, 'content'),
    structured: readObject(row, 'structured_payload'),
    provenance: {
      source: readString(row, 'source'),
      method: readProvenanceMethod(row),
      providedOrInferred: readProvidedOrInferred(row),
      evidence: readEvidence(row),
      actor,
      sourceSystem: 'mindlight',
      sourceRecordId: readString(row, 'id').length > 0 ? readString(row, 'id') : null,
    },
    verification: {
      level: readVerificationLevel(row),
      confidence: readNullableNumber(row, 'confidence'),
    },
    temporal: {
      validFrom: readNullableString(row, 'valid_from'),
      validTo: readNullableString(row, 'valid_to'),
      observedAt: readNullableString(row, 'observed_at'),
      recordedAt: readNullableString(row, 'recorded_at'),
    },
    lifecycle: {
      status: readLifecycleStatus(row),
      supersedes: readNullableString(row, 'supersedes_id'),
      pinned: readBoolean(row, 'pinned'),
      expiresAt: readNullableString(row, 'expires_at'),
    },
    integrity: {
      contentHash: readNullableString(row, 'content_hash'),
    },
    visibility: readVisibility(row),
  };
}

/** Map the row's provenance `method`, defaulting honestly to 'stated' only when explicit. */
function readProvenanceMethod(row: Record<string, unknown>): MemoryProvenanceMethod {
  const value = readString(row, 'method');
  if (value === 'extracted' || value === 'inferred' || value === 'corroborated') return value;
  if (value === 'stated') return 'stated';
  // No explicit method column on the substrate yet: derive from provided/inferred so the
  // method is consistent with the trust label (provided -> stated, inferred -> inferred).
  return readProvidedOrInferred(row) === 'provided' ? 'stated' : 'inferred';
}

/** Read the `source_refs` jsonb array into the evidence urn list (defensive; never throws). */
function readEvidence(row: Record<string, unknown>): string[] {
  const value = row['source_refs'];
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const ref of value) {
    if (typeof ref === 'string' && ref.trim().length > 0) {
      out.push(ref.trim());
      continue;
    }
    if (ref !== null && typeof ref === 'object') {
      const record = ref as Record<string, unknown>;
      const id =
        readString(record, 'event_id') || readString(record, 'id') || readString(record, 'ref');
      if (id.length > 0) out.push(id);
    }
  }
  return out;
}

// ─── The pure bundle assembly (section 7) ─────────────────────────────────────

/**
 * Assemble the owner Memory Bundle from already-mapped assertions. PURE and
 * deterministic (the timestamp is `opts.generatedAt`, never read from a clock here;
 * async only for the WebCrypto checksum digest).
 *
 * Scope rules (section 7 + the section-3 design note):
 *   - `full`       : every assertion (inferred clearly labelled in each `provenance`).
 *   - `gdpr_art20` : ONLY assertions whose `provenance.providedOrInferred === 'provided'`.
 *     Inferred memories are excluded from the portable subset (they stay in the full
 *     bundle). This is the legal portability bar: GDPR Art.20 covers provided data, not
 *     AI-derived inferences. The filter is DECLARED in the manifest (GR-B5a: never a
 *     silent count delta), and does not mark the bundle incomplete.
 *
 * `manifestInput` carries the I/O-side facts (rows the read returned, omissions the read
 * declared). Omitted (the pure-assembly callers), it defaults to `rowsRead =
 * assertions.length` with no upstream omissions.
 *
 * `id`     = `urn:mindlight:bundle:<nonprofitId>:<scope>`.
 * `issuer` = the org DID urn (the org owns the bundle).
 */
export async function buildMemoryBundle(
  assertions: MemoryAssertionJsonLd[],
  opts: MemoryExportOptions,
  manifestInput?: Partial<MemoryManifestInput>,
): Promise<MemoryBundle> {
  const memories =
    opts.scope === 'gdpr_art20'
      ? assertions.filter((a) => a.provenance.providedOrInferred === 'provided')
      : assertions.slice();
  const declaredOmissions: MemoryExportOmission[] = (
    manifestInput?.declaredOmissions ?? []
  ).slice();
  const scopeFiltered = assertions.length - memories.length;
  if (scopeFiltered > 0) {
    declaredOmissions.push({
      reason: 'scope_filtered_inferred',
      count: scopeFiltered,
      detail:
        'The gdpr_art20 scope excludes inferred memories by design (GDPR Art.20 covers provided data); they remain in the full owner bundle.',
    });
  }
  const manifest = await computeBundleManifest(memories, {
    rowsRead: manifestInput?.rowsRead ?? assertions.length,
    declaredOmissions,
  });
  return {
    '@context': MEMORY_JSONLD_CONTEXT,
    type: ['MemoryBundle'],
    id: `urn:mindlight:bundle:${opts.nonprofitId}:${opts.scope}`,
    issuer: orgDid(opts.nonprofitId),
    scope: opts.scope,
    generatedAt: opts.generatedAt,
    memoryCount: memories.length,
    memories,
    manifest,
  };
}

export { MEMORY_JSONLD_CONTEXT };
