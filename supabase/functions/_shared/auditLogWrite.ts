/**
 * Shared helper for writing hash-chained rows directly into `public.audit_logs`
 * from Edge functions. Lives here (instead of HTTP-posting to the `audit-logger`
 * function) so per-turn Phil writes do not pay an HTTP round trip per decision.
 *
 * Per `PROGRESS.md` §"Audit-flagged adjustments" (Sprint 1.4 rule): insert
 * directly into `audit_logs`, do NOT HTTP-hop to `audit-logger`. The
 * `audit-logger` Edge function stays for GUI-side fire-and-forget writes;
 * Phil-runtime callers should use this helper.
 *
 * Every row records `metadata.chain = { v: 1, alg: 'SHA-256', prevHash, entryHash }`
 * linked to the latest prior entry for the same `nonprofit_id` (or
 * `GENESIS_AUDIT_HASH` for the first chained entry).
 *
 * - `writeAuditLog`: fail-soft variant; surfaces failures via `error`.
 * - `writeAuditLogRequired`: fail-closed variant for consequential write ports;
 *   throws `AuditLogWriteError` if persisting the audit row fails.
 *
 * Schema reference: `supabase/migrations/00000000000000_baseline.sql`
 *   audit_logs(id, created_at, user_id, nonprofit_id, action, status,
 *              original_data, proposed_data, audit_decision, metadata)
 */

/** Initial hash used when an organization has no prior chained audit row. */
export const GENESIS_AUDIT_HASH = '0'.repeat(64);

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export interface AuditLogQueryError {
  message?: string;
}

export interface AuditLogRowRecord {
  id?: unknown;
  metadata?: unknown;
}

export interface AuditLogSingleResult {
  data: { id?: unknown } | null;
  error: AuditLogQueryError | Error | null;
}

export interface AuditLogListResult {
  data: ReadonlyArray<AuditLogRowRecord> | null;
  error: AuditLogQueryError | Error | null;
}

export interface AuditLogInsertSelectChain {
  single?(): PromiseLike<AuditLogSingleResult>;
  maybeSingle?(): PromiseLike<AuditLogSingleResult>;
}

export interface AuditLogInsertChain {
  select(columns: string): AuditLogInsertSelectChain;
}

export interface AuditLogFilterChain extends PromiseLike<AuditLogListResult> {
  eq?(column: string, value: string): AuditLogFilterChain;
  is?(column: string, value: null): AuditLogFilterChain;
  order?(column: string, options: { ascending: boolean }): AuditLogFilterChain;
  limit?(count: number): PromiseLike<AuditLogListResult> | AuditLogFilterChain;
}

export interface AuditLogTableClient {
  insert(row: Record<string, unknown>): AuditLogInsertChain;
  select?(columns: string): AuditLogFilterChain;
}

/** Minimal structural subset of a Supabase client needed by `auditLogWrite`. */
export interface ServiceRoleClient {
  from(table: 'audit_logs'): AuditLogTableClient;
}

/** Sha-256 of an arbitrary input. Returns hex; truncates on the caller side. */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/** Compute a stable hash for a JSON-serializable payload. */
export async function stableHashJson(value: unknown): Promise<string> {
  // JSON.stringify with a key-sorted replacer gives a stable shape for
  // the common case where payload key order may shift between turns.
  const replacer = (_key: string, val: unknown) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const entries = Object.entries(val as Record<string, unknown>);
      entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      const sorted: Record<string, unknown> = {};
      for (const [k, v] of entries) sorted[k] = v;
      return sorted;
    }
    return val;
  };
  return await sha256Hex(JSON.stringify(value, replacer));
}

/**
 * Status values consumed downstream by SOX / compliance tooling. The
 * `audit_logs.status` column is free-form text but the project uses these
 * sentinels throughout: `CLEARED` (write succeeded / allowed), `VETOED`
 * (blocked by policy), `FLAGGED` (manual review).
 */
export type AuditLogStatus = 'CLEARED' | 'VETOED' | 'FLAGGED' | 'completed' | 'failure';

export interface AuditChainEntry {
  v: 1;
  alg: 'SHA-256';
  prevHash: string;
  entryHash: string;
}

export interface AuditChainRow {
  action: string;
  status: string;
  nonprofit_id?: string | null;
  user_id?: string | null;
  audit_decision?: string | null;
  original_data?: unknown;
  proposed_data?: unknown;
  metadata?: unknown;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  brokenIndex: number | null;
  reason: string | null;
}

export interface AuditEntryHashInput {
  prevHash: string;
  action: string;
  status: string;
  nonprofitId?: string | null;
  userId?: string | null;
  auditDecision?: string | null;
  originalData?: unknown;
  proposedData?: unknown;
}

export interface AuditLogInsertOptions {
  /** Resolved Supabase service-role client (call site owns the lifecycle). */
  client: ServiceRoleClient;
  /** Required: action verb, conventionally `phil.<job_id>.<event>`. */
  action: string;
  /** Required even for system writes; downstream relies on a present value. */
  status: AuditLogStatus;
  /** Optional. Phil turns set this from the routed nonprofit. */
  nonprofitId?: string | null;
  /** Optional. `auth.uid()` for user-driven writes; null for system jobs. */
  userId?: string | null;
  /** Optional. Pre-edit state (or input snapshot for read-only actions). */
  originalData?: unknown;
  /** Optional. Post-edit state (or output snapshot for read-only actions). */
  proposedData?: unknown;
  /** Optional decision tag (e.g. `pursue` / `pass` for a grant decision). */
  auditDecision?: string | null;
  /** Optional structured metadata; merged with the writer tag. */
  metadata?: Record<string, unknown>;
}

export interface AuditLogInsertResult {
  /** UUID of the written `audit_logs` row, when the write succeeded. */
  id: string | null;
  error: Error | null;
  /** Computed SHA-256 chain hash for the inserted row when the write succeeded. */
  entryHash?: string | null;
}

export interface RequiredAuditLogResult {
  id: string;
  entryHash: string;
}

/** Typed fail-closed error raised when persisting a required audit row fails. */
export class AuditLogWriteError extends Error {
  constructor() {
    super('audit_logs write failed');
    this.name = 'AuditLogWriteError';
  }
}

/** Compute the canonical SHA-256 chain hash for a single audit log entry. */
export function computeAuditEntryHash(input: AuditEntryHashInput): Promise<string> {
  return stableHashJson({
    v: 1,
    prevHash: input.prevHash,
    action: input.action,
    status: input.status,
    nonprofitId: input.nonprofitId ?? null,
    userId: input.userId ?? null,
    auditDecision: input.auditDecision ?? null,
    originalData: input.originalData ?? null,
    proposedData: input.proposedData ?? null,
  });
}

function extractChain(metadata: unknown): AuditChainEntry | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const chain = (metadata as Record<string, unknown>).chain;
  if (!chain || typeof chain !== 'object' || Array.isArray(chain)) return null;
  const raw = chain as Record<string, unknown>;
  if (
    raw.v !== 1 ||
    raw.alg !== 'SHA-256' ||
    typeof raw.prevHash !== 'string' ||
    typeof raw.entryHash !== 'string' ||
    !SHA256_HEX_RE.test(raw.prevHash) ||
    !SHA256_HEX_RE.test(raw.entryHash)
  ) {
    return null;
  }
  return { v: 1, alg: 'SHA-256', prevHash: raw.prevHash, entryHash: raw.entryHash };
}

/** Verify hash linkage and entry payloads across oldest-first `audit_logs` rows. */
export async function verifyAuditHashChain(
  rows: ReadonlyArray<AuditChainRow>,
): Promise<AuditChainVerificationResult> {
  let expectedPrevHash = GENESIS_AUDIT_HASH;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const chain = extractChain(row.metadata);
    if (!chain) {
      return {
        valid: false,
        brokenIndex: i,
        reason: `missing or malformed chain metadata at index ${i}`,
      };
    }
    if (chain.prevHash !== expectedPrevHash) {
      return { valid: false, brokenIndex: i, reason: `prevHash mismatch at index ${i}` };
    }
    const expectedEntryHash = await computeAuditEntryHash({
      prevHash: chain.prevHash,
      action: row.action,
      status: row.status,
      nonprofitId: row.nonprofit_id ?? null,
      userId: row.user_id ?? null,
      auditDecision: row.audit_decision ?? null,
      originalData: row.original_data ?? null,
      proposedData: row.proposed_data ?? null,
    });
    if (chain.entryHash !== expectedEntryHash) {
      return { valid: false, brokenIndex: i, reason: `entryHash mismatch at index ${i}` };
    }
    expectedPrevHash = chain.entryHash;
  }
  return { valid: true, brokenIndex: null, reason: null };
}

function toError(raw: unknown): Error {
  if (raw instanceof Error) return raw;
  if (typeof raw === 'object' && raw !== null && 'message' in raw) {
    const msg = (raw as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.length > 0) return new Error(msg);
  }
  return new Error(String(raw));
}

async function readPreviousAuditHash(
  client: ServiceRoleClient,
  nonprofitId: string | null | undefined,
): Promise<string> {
  try {
    const tableApi = client.from('audit_logs');
    if (!tableApi || typeof tableApi.select !== 'function') return GENESIS_AUDIT_HASH;

    let query: AuditLogFilterChain = tableApi.select('id, metadata');
    if (nonprofitId !== undefined && nonprofitId !== null) {
      if (typeof query?.eq !== 'function') return GENESIS_AUDIT_HASH;
      query = query.eq('nonprofit_id', nonprofitId);
    } else if (typeof query?.is === 'function') {
      query = query.is('nonprofit_id', null);
    }

    if (typeof query?.order !== 'function') {
      return GENESIS_AUDIT_HASH;
    }

    const ordered = query.order('created_at', { ascending: false });
    if (typeof ordered?.limit !== 'function') {
      return GENESIS_AUDIT_HASH;
    }

    const { data, error } = await ordered.limit(1);
    if (error || !Array.isArray(data) || data.length === 0) return GENESIS_AUDIT_HASH;
    return extractChain(data[0]?.metadata)?.entryHash ?? GENESIS_AUDIT_HASH;
  } catch (caught: unknown) {
    if (caught instanceof TypeError) return GENESIS_AUDIT_HASH;
    console.warn('[auditLogWrite] prevHash lookup threw:', toError(caught).message);
    return GENESIS_AUDIT_HASH;
  }
}

/**
 * Write a single hash-chained row to `audit_logs` using the supplied service-role
 * client. Never throws; failures surface via the returned `error` and `console.warn`.
 */
export async function writeAuditLog(options: AuditLogInsertOptions): Promise<AuditLogInsertResult> {
  const {
    client,
    action,
    status,
    nonprofitId,
    userId,
    originalData,
    proposedData,
    auditDecision,
    metadata,
  } = options;

  try {
    const prevHash = await readPreviousAuditHash(client, nonprofitId);
    const entryHash = await computeAuditEntryHash({
      prevHash,
      action,
      status,
      nonprofitId,
      userId,
      auditDecision,
      originalData,
      proposedData,
    });

    const row: Record<string, unknown> = {
      action,
      status,
      nonprofit_id: nonprofitId ?? null,
      user_id: userId ?? null,
      original_data: originalData === undefined ? null : originalData,
      proposed_data: proposedData === undefined ? null : proposedData,
      audit_decision: auditDecision ?? null,
      metadata: {
        writer: 'edge.shared.auditLogWrite',
        ...(metadata ?? {}),
        chain: { v: 1, alg: 'SHA-256', prevHash, entryHash },
      },
    };

    const inserted = client.from('audit_logs').insert(row).select('id');
    const { data, error } =
      typeof inserted?.single === 'function'
        ? await inserted.single()
        : typeof inserted?.maybeSingle === 'function'
          ? await inserted.maybeSingle()
          : { data: null, error: new Error('audit_logs insert select missing single/maybeSingle') };

    if (error) {
      const err = toError(error);
      console.warn('[auditLogWrite] insert failed:', err.message);
      return { id: null, error: err, entryHash: null };
    }

    return {
      id: typeof data?.id === 'string' ? data.id : null,
      error: null,
      entryHash,
    };
  } catch (caught: unknown) {
    const err = toError(caught);
    console.warn('[auditLogWrite] insert threw:', err.message);
    return { id: null, error: err, entryHash: null };
  }
}

/**
 * Fail-closed audit writer for consequential actions. Guarantees both that no
 * insert error occurred and that a row id was returned, throwing
 * `AuditLogWriteError` otherwise.
 */
export async function writeAuditLogRequired(
  options: AuditLogInsertOptions,
): Promise<RequiredAuditLogResult> {
  const result = await writeAuditLog(options);
  if (result.error !== null || !result.id || !result.entryHash) {
    throw new AuditLogWriteError();
  }
  return { id: result.id, entryHash: result.entryHash };
}
