/**
 * Live Postgres stores for `phil_monitors`, `phil_memory_logs` / `phil_memory_currents`,
 * `phil_org_guardrails`, and durable `phil_jobs` actor wakes. Zero `any`, zero em dashes.
 */
import {
  MONITOR_SOURCE_STREAMS,
  type MonitorSourceStream,
  type MonitorTaskLevel,
  type PhilMonitorRow,
  validateMonitorPredicate,
} from '../monitors/mod.ts';
import {
  buildMemoryCurrentPath,
  MEMORY_CURRENT_PROVENANCE,
  type MemoryCurrentDocument,
  type MemoryCurrentScopeKind,
  type MemoryCurrentsStore,
  type MemoryLogEntry,
  parseMemoryCurrentPath,
} from '../philMemoryCurrents.ts';
import { DEFAULT_ORG_AUTO_GUARDRAILS, type OrgAutoGuardrails } from '../taskRuns/autoCeiling.ts';
import type { TaskMonitorSource } from '../taskRuns/types.ts';
import { computeActorPayloadSha256 } from './policy.ts';
import {
  type ActorAddress,
  ActorBridgeError,
  type ActorMessage,
  type ActorSignal,
  formatActorId,
  parseActorId,
} from './types.ts';

export const ACTOR_WAKE_JOB_TYPE = 'actor_wake' as const;
const MONITOR_COLS =
  'id, nonprofit_id, created_by, acting_user_id, title, source_stream, predicate, action_descriptor, approval_level, coalesce_window_seconds, expires_at, status, created_at';
const LOG_COLS =
  'log_seq, scope, scope_key, case_id, is_confidential, event_kind, markdown_body, source_refs, created_at';
const CURRENT_COLS =
  'scope, scope_key, case_id, is_confidential, markdown_body, last_log_seq, provenance, updated_at';
const GUARDRAILS_COLS = 'paused, auto_enabled, auto_max_amount_cents, allow_external_send_auto';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STREAMS: ReadonlySet<string> = new Set(MONITOR_SOURCE_STREAMS);
const LEVELS: ReadonlySet<string> = new Set('suggest,approve,auto'.split(','));
const SCOPES: ReadonlySet<string> = new Set('org,leadership,user,thread,case'.split(','));
const VIS: Record<string, string> = { org: 'team', leadership: 'admins', user: 'private' };

export type LiveQueryResult = { data: unknown; error: { code?: string; message?: string } | null };
export type LiveSingleChain = Record<'single' | 'maybeSingle', () => PromiseLike<LiveQueryResult>>;
export interface LiveFilterQuery extends PromiseLike<LiveQueryResult>, LiveSingleChain {
  eq(col: string, val: string): LiveFilterQuery;
  gt(col: string, val: number): LiveFilterQuery;
  in(col: string, vals: string[]): LiveFilterQuery;
  is(col: string, val: null): LiveFilterQuery;
  order(col: string, opts: { ascending: boolean }): LiveFilterQuery;
  limit(n: number): LiveFilterQuery;
  select(cols: string): LiveSingleChain;
}
export interface LiveStoresDbClient {
  from(table: string): {
    select(cols: string): LiveFilterQuery;
    insert(row: Record<string, unknown>): { select(cols: string): LiveSingleChain };
    update(row: Record<string, unknown>): LiveFilterQuery;
    upsert(row: Record<string, unknown>, o?: { onConflict?: string }): PromiseLike<LiveQueryResult>;
  };
}
export type AppendMemoryLogInput = Pick<MemoryLogEntry, 'scopeKind' | 'eventKind' | 'summary'> &
  Partial<Pick<MemoryLogEntry, 'scopeKey' | 'caseId' | 'isConfidential' | 'sourceRef'>> & {
    nonprofitId: string;
    createdBy?: string | null;
  };
export interface LiveMemoryCurrentsStore extends MemoryCurrentsStore {
  appendLogEntry(entry: AppendMemoryLogInput): Promise<MemoryLogEntry>;
}
export type EnqueueActorWakeJobInput = {
  target: ActorAddress | string;
  nonprofitId?: string;
  actingUserId: string;
  signal?: ActorSignal<string, unknown>;
  message?: ActorMessage<string, unknown>;
  idempotencyKey?: string;
  runAfter?: Date;
  maxAttempts?: number;
  jobType?: string;
};
export type EnqueueActorWakeJobResult =
  | { status: 'queued'; jobId: string; actorId: string; idempotencyKey: string }
  | { status: 'duplicate'; actorId: string; idempotencyKey: string }
  | { status: 'failed'; actorId: string; idempotencyKey: string; reason: string };

const rec = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
const asUuid = (v: string | null | undefined): string | null => (v && UUID_RE.test(v) ? v : null);
const toInt = (v: unknown, fb = 0): number => {
  const n =
    typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) ? n : fb;
};
const mustOk = (r: LiveQueryResult, msg: string): unknown => {
  if (r.error) throw new Error(`${msg}: ${r.error.message ?? 'error'}`);
  return r.data;
};
const mapRows = <T>(data: unknown, fn: (x: unknown) => T | null): T[] =>
  (Array.isArray(data) ? data : []).map(fn).filter((x): x is T => x !== null);

function toMonitorRow(raw: unknown): PhilMonitorRow | null {
  const r = rec(raw);
  const [id, nonprofitId, title] = [str(r.id), str(r.nonprofit_id), str(r.title)];
  const createdBy = str(r.acting_user_id) ?? str(r.created_by);
  const [s, l] = [str(r.source_stream), str(r.approval_level)];
  if (!id || !nonprofitId || !createdBy || !title || !s || !STREAMS.has(s)) return null;
  if (!l || !LEVELS.has(l)) return null;
  const sourceStream = s as MonitorSourceStream;
  const check = validateMonitorPredicate(r.predicate, sourceStream);
  if (!check.ok || !check.predicate) return null;
  const d = rec(r.action_descriptor);
  const rawActs = Array.isArray(d.allowedActions) ? d.allowedActions : [];
  const allowedActions = rawActs.filter((a): a is string => typeof a === 'string');
  const instructions = typeof d.instructions === 'string' ? d.instructions : '';
  const coalesceWindowSeconds = toInt(r.coalesce_window_seconds, 120);
  const [installId, expiresAt] = [str(d.installId), str(r.expires_at)];
  const createdAt = str(r.created_at);
  const a = { id, nonprofitId, installId, createdBy, title, instructions };
  const b = { status: 'active' as const, level: l as MonitorTaskLevel, sourceStream };
  const c = { predicate: check.predicate, coalesceWindowSeconds, expiresAt, allowedActions };
  return { ...a, ...b, ...c, ...(createdAt ? { createdAt } : {}) };
}
function toLogEntry(raw: unknown): MemoryLogEntry | null {
  const r = rec(raw);
  const [seq, s] = [toInt(r.log_seq, -1), str(r.scope)];
  if (seq <= 0 || !s || !SCOPES.has(s)) return null;
  const scopeKind = s as MemoryCurrentScopeKind;
  const scopeKey = scopeKind === 'org' || scopeKind === 'leadership' ? scopeKind : str(r.scope_key);
  if (!scopeKey) return null;
  const refs = Array.isArray(r.source_refs) ? r.source_refs : [];
  const caseId = str(r.case_id) ?? (scopeKind === 'case' ? scopeKey : null);
  const summary = typeof r.markdown_body === 'string' ? r.markdown_body : '';
  const sourceRef = refs.length > 0 ? str(rec(refs[0]).ref) : null;
  const createdAt = str(r.created_at) ?? new Date().toISOString();
  const a = { seq, scopeKind, scopeKey, caseId, isConfidential: r.is_confidential === true };
  return { ...a, eventKind: str(r.event_kind) ?? 'observation', summary, sourceRef, createdAt };
}

export function createLiveMonitorWatchSource(db: LiveStoresDbClient): Required<TaskMonitorSource> {
  return {
    async listActiveMonitors(orgId: string): Promise<readonly PhilMonitorRow[]> {
      const q = db.from('phil_monitors').select(MONITOR_COLS).eq('nonprofit_id', orgId.trim());
      const res = await q.eq('status', 'active').is('deleted_at', null).limit(200);
      return mapRows(mustOk(res, 'phil_monitors list failed'), toMonitorRow);
    },
    async markMonitorsExpired(orgId: string, ids: readonly string[], now: Date): Promise<void> {
      if (ids.length === 0) return;
      const patch = { status: 'expired', updated_at: now.toISOString() };
      const q = db.from('phil_monitors').update(patch).eq('nonprofit_id', orgId.trim());
      const active = q.eq('status', 'active').is('deleted_at', null);
      mustOk(await active.in('id', [...ids]), 'phil_monitors expire failed');
    },
  };
}

export async function loadLiveOrgGuardrails(db: LiveStoresDbClient, orgId: string) {
  const q = db.from('phil_org_guardrails').select(GUARDRAILS_COLS).eq('nonprofit_id', orgId.trim());
  const data = mustOk(await q.is('deleted_at', null).maybeSingle(), 'phil_org_guardrails failed');
  if (!data) return DEFAULT_ORG_AUTO_GUARDRAILS;
  const r = rec(data);
  const m = toInt(r.auto_max_amount_cents, -1);
  const a = { paused: r.paused === true, autoEnabled: r.auto_enabled === true };
  return {
    ...a,
    autoMaxAmountCents: m >= 0 ? m : null,
    allowExternalSendAuto: r.allow_external_send_auto === true,
  };
}

function makeMemRow(org: string, s: MemoryCurrentScopeKind, k: string, cid?: string | null) {
  const vis = s === 'case' ? 'case_assigned' : (VIS[s] ?? 'team');
  const [uid, tid] = [s === 'user' ? asUuid(k) : null, s === 'thread' ? k : null];
  const a = { nonprofit_id: org, scope: s, scope_key: k, visibility: vis };
  const b = { owner_user_id: uid, thread_id: tid, case_id: asUuid(s === 'case' ? k : cid?.trim()) };
  return { ...a, ...b, provenance: MEMORY_CURRENT_PROVENANCE };
}
async function appendMemoryLog(db: LiveStoresDbClient, e: AppendMemoryLogInput) {
  const org = e.nonprofitId.trim();
  const isOrg = e.scopeKind === 'org' || e.scopeKind === 'leadership';
  const k = isOrg ? e.scopeKind : (e.scopeKey?.trim() ?? '');
  if (!org || !buildMemoryCurrentPath(e.scopeKind, k)) throw new Error('Invalid memory scope');
  const base = makeMemRow(org, e.scopeKind, k, e.caseId);
  const a = { event_kind: e.eventKind.trim() || 'observation', markdown_body: e.summary };
  const b = { is_confidential: Boolean(e.isConfidential), created_by: asUuid(e.createdBy) };
  const row = { ...base, ...a, ...b, source_refs: e.sourceRef ? [{ ref: e.sourceRef }] : [] };
  const res = await db.from('phil_memory_logs').insert(row).select(LOG_COLS).single();
  const parsed = toLogEntry(mustOk(res, 'phil_memory_logs insert failed'));
  if (!parsed) throw new Error('phil_memory_logs returned malformed row');
  return parsed;
}
async function listMemoryLogs(
  db: LiveStoresDbClient,
  r: { nonprofitId: string; afterSeq?: number },
) {
  const q = db.from('phil_memory_logs').select(LOG_COLS).eq('nonprofit_id', r.nonprofitId.trim());
  const live = q.is('deleted_at', null);
  const hasAfter = typeof r.afterSeq === 'number' && r.afterSeq > 0;
  const res = await (hasAfter
    ? live.gt('log_seq', r.afterSeq!).order('log_seq', { ascending: true }).limit(500)
    : live.order('log_seq', { ascending: false }).limit(500));
  const out = mapRows(mustOk(res, 'phil_memory_logs read failed'), toLogEntry);
  return out.sort((a, b) => a.seq - b.seq);
}
async function readMemoryCurrent(
  db: LiveStoresDbClient,
  r: { nonprofitId: string; virtualPath: string },
) {
  const [p, org] = [parseMemoryCurrentPath(r.virtualPath), r.nonprofitId.trim()];
  if (!p) return null;
  const q = db.from('phil_memory_currents').select(CURRENT_COLS).eq('nonprofit_id', org);
  const f = q.eq('scope', p.scopeKind).eq('scope_key', p.scopeKey);
  const data = mustOk(await f.is('deleted_at', null).maybeSingle(), 'read failed');
  if (!data) return null;
  const row = rec(data);
  const caseId = str(row.case_id) ?? (p.scopeKind === 'case' ? p.scopeKey : null);
  const markdown = typeof row.markdown_body === 'string' ? row.markdown_body : '';
  const lastLogSeq = Math.max(0, toInt(row.last_log_seq, 0));
  const updatedAt = str(row.updated_at) ?? new Date().toISOString();
  const a = { nonprofitId: org, virtualPath: p.virtualPath, scopeKind: p.scopeKind };
  const b = { scopeKey: p.scopeKey, caseId, isConfidential: row.is_confidential === true };
  return { ...a, ...b, markdown, lastLogSeq, provenance: MEMORY_CURRENT_PROVENANCE, updatedAt };
}
async function writeMemoryCurrent(db: LiveStoresDbClient, doc: MemoryCurrentDocument) {
  const [p, org] = [parseMemoryCurrentPath(doc.virtualPath), doc.nonprofitId.trim()];
  if (!p || !org) throw new Error(`Invalid current path: ${doc.virtualPath}`);
  const q = db.from('phil_memory_currents').select('id, version, last_log_seq');
  const f = q.eq('nonprofit_id', org).eq('scope', p.scopeKind).eq('scope_key', p.scopeKey);
  const prev = rec(mustOk(await f.maybeSingle(), 'read failed'));
  const hasPrev = Boolean(prev.id);
  const seq = Math.max(
    hasPrev ? toInt(prev.last_log_seq, 0) : 0,
    Math.max(0, Math.trunc(doc.lastLogSeq)),
  );
  const ver = hasPrev ? Math.max(1, toInt(prev.version, 1) + 1) : 1;
  const base = makeMemRow(org, p.scopeKind, p.scopeKey, doc.caseId);
  const a = { is_confidential: Boolean(doc.isConfidential), markdown_body: doc.markdown };
  const b = { last_log_seq: seq, version: ver, source_refs: [], updated_at: doc.updatedAt };
  const u = db
    .from('phil_memory_currents')
    .upsert(
      { ...base, ...a, ...b, deleted_at: null },
      { onConflict: 'nonprofit_id,scope,scope_key' },
    );
  mustOk(await u, 'upsert failed');
}

export function createLiveMemoryCurrentsStore(db: LiveStoresDbClient): LiveMemoryCurrentsStore {
  return {
    appendLogEntry: (e) => appendMemoryLog(db, e),
    listPendingLogEntries: (r) => listMemoryLogs(db, r),
    readCurrent: (r) => readMemoryCurrent(db, r),
    writeCurrent: (doc) => writeMemoryCurrent(db, doc),
  };
}

export async function enqueueActorWakeJob(
  db: LiveStoresDbClient,
  input: EnqueueActorWakeJobInput,
): Promise<EnqueueActorWakeJobResult> {
  const addr = typeof input.target === 'string' ? parseActorId(input.target) : { ...input.target };
  const actorId = formatActorId(addr);
  if (input.nonprofitId !== undefined && input.nonprofitId.trim() !== addr.nonprofitId) {
    throw new ActorBridgeError('invalid_address', 'actor nonprofitId mismatch');
  }
  const uid = asUuid(input.actingUserId.trim());
  if (!uid) throw new ActorBridgeError('invalid_payload', 'actingUserId must be UUID');
  const hasSig = Boolean(input.signal?.signal.trim());
  if (hasSig === Boolean(input.message?.type.trim())) {
    throw new ActorBridgeError('invalid_payload', 'provide signal xor message');
  }
  const [sig, msg] = [input.signal ?? null, input.message ?? null];
  const digest = await computeActorPayloadSha256({ actorId, s: sig, m: msg });
  const key = input.idempotencyKey?.trim() || `actor_wake:${actorId}:${digest.slice(0, 32)}`;
  const env = sig ? { signal: sig } : { message: msg };
  const payload = { actorId, address: addr, deliveryKind: hasSig ? 'signal' : 'message', ...env };
  const maxAttempts = Math.max(1, Math.min(20, Math.trunc(input.maxAttempts ?? 5)));
  const jobType = input.jobType?.trim() || ACTOR_WAKE_JOB_TYPE;
  const a = { nonprofit_id: addr.nonprofitId, user_id: uid, job_type: jobType };
  const b = { status: 'pending', lane: 'worker', max_attempts: maxAttempts, payload };
  const row = {
    ...a,
    ...b,
    idempotency_key: key,
    run_after: (input.runAfter ?? new Date()).toISOString(),
  };
  const { data, error } = await db.from('phil_jobs').insert(row).select('id').single();
  if (error?.code === '23505') return { status: 'duplicate', actorId, idempotencyKey: key };
  if (error) {
    return { status: 'failed', actorId, idempotencyKey: key, reason: error.message ?? 'failed' };
  }
  return { status: 'queued', jobId: str(rec(data).id) ?? '', actorId, idempotencyKey: key };
}
