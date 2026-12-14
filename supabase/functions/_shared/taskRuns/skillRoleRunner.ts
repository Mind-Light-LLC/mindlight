/**
 * Edge execution seam for per-skill Postgres roles (Phil always-on, AO2 phase 2).
 * Implements docs/engineering/AGENT_EXECUTION_IDENTITY.md:
 *   1. Role selection is strictly server-side (`skillRoleForTaskDescriptor`).
 *   2. Connections read `PHIL_RUNNER_DB_URL` (`phil_runner_a` / `phil_runner_b` only).
 *   3. Every skill DB operation runs in one transaction with `SET LOCAL ROLE` and
 *      `set_config('request.jwt.claims', $1, true)` (`{ role, org, run, assigner, exp }`, no `sub`).
 *   4. Scoped callbacks cannot execute role/claim/transaction control statements.
 *   5. Unset or unreachable `PHIL_RUNNER_DB_URL` returns `fallback_to_stage` (never `SUPABASE_DB_URL`).
 */

import type { TaskActionV1 } from '../lam/lamTaskActionTypes.ts';
import type { TaskDescriptorV1 } from '../widgets/descriptorV1.ts';
import { uuidFromKey } from './steps.ts';

export const PHIL_RUNNER_DB_URL_ENV = 'PHIL_RUNNER_DB_URL' as const;
export const SKILL_ROLE_NAMES = ['phil_skill_gifts_match'] as const;
export type SkillRoleName = (typeof SKILL_ROLE_NAMES)[number];
export const RUNNER_LOGIN_NAMES = ['phil_runner_a', 'phil_runner_b'] as const;
export type RunnerLoginName = (typeof RUNNER_LOGIN_NAMES)[number];
export const MAX_SKILL_CLAIM_TTL_SECONDS = 300;
export const DEFAULT_SKILL_CLAIM_TTL_SECONDS = 120;

const SKILL_ROLE_SET = new Set<string>(SKILL_ROLE_NAMES);
const RUNNER_LOGIN_SET = new Set<string>(RUNNER_LOGIN_NAMES);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const GIFTS_MATCH_READS = new Set<string>([
  'donations.amount',
  'donations.deposit_date',
  'financial_transactions.reconciled_at',
]);
const GIFTS_MATCH_ACTIONS = new Set<string>([
  'donor-list',
  'financial-transactions',
  'team-list',
  'member-task-assign',
]);
const FORBIDDEN_SCOPED_SQL =
  /\b(set\s+local\s+role|set\s+role|reset\s+role|set\s+session\s+authorization|set_config|begin|commit|rollback|savepoint|release\s+savepoint)\b/i;
const SQL_BEGIN = 'begin';
const SQL_COMMIT = 'commit';
const SQL_ROLLBACK = 'rollback';

export interface SkillRunClaims {
  role: SkillRoleName;
  org: string;
  run: string;
  assigner: string;
  exp: number;
}

export type RunnerDbUrlParseResult =
  | {
      ok: true;
      url: string;
      login: RunnerLoginName;
      poolerUser: string;
      host: string;
      port: number;
    }
  | {
      ok: false;
      reason:
        | 'missing_url'
        | 'invalid_url'
        | 'invalid_protocol'
        | 'invalid_runner_login'
        | 'missing_runner_password';
    };

export interface SkillSqlQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount: number;
}

export interface SkillSqlConnection {
  query<Row = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<SkillSqlQueryResult<Row>>;
  close(): Promise<void>;
}

export interface ScopedSkillSql {
  readonly role: SkillRoleName;
  readonly claims: Readonly<SkillRunClaims>;
  query<Row = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<SkillSqlQueryResult<Row>>;
}

export type SkillConnectorFactory = (
  parsed: Extract<RunnerDbUrlParseResult, { ok: true }>,
) => Promise<SkillSqlConnection>;

export function isSkillRoleName(value: unknown): value is SkillRoleName {
  return typeof value === 'string' && SKILL_ROLE_SET.has(value);
}

/** Resolves the Postgres skill role strictly from the server-loaded template descriptor. */
export function skillRoleForTaskDescriptor(
  descriptor: TaskDescriptorV1 | null | undefined,
): SkillRoleName | null {
  if (!descriptor || descriptor.kind !== 'task') return null;
  if (
    descriptor.tab === 'financials' &&
    descriptor.title.trim().toLowerCase() === 'match gifts to the books' &&
    descriptor.reads.length > 0 &&
    descriptor.reads.every((path) => GIFTS_MATCH_READS.has(path)) &&
    descriptor.actions.every((action) => GIFTS_MATCH_ACTIONS.has(action))
  ) {
    return 'phil_skill_gifts_match';
  }
  return null;
}

/** Validates `PHIL_RUNNER_DB_URL` (`phil_runner_a` or `phil_runner_b` only, never `SUPABASE_DB_URL`). */
export function parseRunnerDbUrl(rawUrl: string | undefined | null): RunnerDbUrlParseResult {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return { ok: false, reason: 'missing_url' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return { ok: false, reason: 'invalid_protocol' };
  }
  const poolerUser = decodeURIComponent(parsed.username ?? '').trim();
  const baseLogin = poolerUser.split('.')[0] ?? '';
  if (!RUNNER_LOGIN_SET.has(baseLogin)) return { ok: false, reason: 'invalid_runner_login' };
  if (!decodeURIComponent(parsed.password ?? '')) {
    return { ok: false, reason: 'missing_runner_password' };
  }
  const port = parsed.port ? Number(parsed.port) : 6543;
  if (!Number.isInteger(port) || port <= 0 || port > 65535 || !parsed.hostname) {
    return { ok: false, reason: 'invalid_url' };
  }
  return {
    ok: true,
    url: trimmed,
    login: baseLogin as RunnerLoginName,
    poolerUser,
    host: parsed.hostname,
    port,
  };
}

export function readRunnerDbUrl(
  readEnv: (key: string) => string | undefined = (key) => Deno.env.get(key),
): RunnerDbUrlParseResult {
  return parseRunnerDbUrl(readEnv(PHIL_RUNNER_DB_URL_ENV));
}

export interface BuildSkillRunClaimsInput {
  role: SkillRoleName;
  org: string;
  runId: string;
  assignerId: string;
  nowMs?: number;
  ttlSeconds?: number;
}

/** Mints server-set `request.jwt.claims` (`{ role, org, run, assigner, exp }`, no `sub`). */
export function buildSkillRunClaims(input: BuildSkillRunClaimsInput): SkillRunClaims {
  if (!isSkillRoleName(input.role)) throw new Error(`Invalid skill role: ${String(input.role)}`);
  const org = input.org.trim();
  if (!org) throw new Error('Skill run claims require a non-empty org');
  const run = input.runId.trim().toLowerCase();
  if (!UUID_RE.test(run)) throw new Error('Skill run claims require a canonical UUID runId');
  const assigner = input.assignerId.trim().toLowerCase();
  if (!UUID_RE.test(assigner))
    throw new Error('Skill run claims require a canonical UUID assignerId');
  const ttl = input.ttlSeconds ?? DEFAULT_SKILL_CLAIM_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl <= 0 || ttl > MAX_SKILL_CLAIM_TTL_SECONDS) {
    throw new Error(`Skill run claims ttlSeconds must be 1..${MAX_SKILL_CLAIM_TTL_SECONDS}`);
  }
  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  return { role: input.role, org, run, assigner, exp: nowSeconds + ttl };
}

/** Rejects role-switching, claim-mutating, or multi-statement SQL inside a scoped block. */
export function assertScopedSkillStatement(sql: string): void {
  const trimmed = sql.trim();
  if (!trimmed) throw new Error('Empty SQL statement in scoped skill block');
  const stripped = trimmed.replace(/;+\s*$/, '');
  if (stripped.includes(';')) {
    throw new Error('Multi-statement SQL is forbidden inside a scoped skill transaction');
  }
  if (FORBIDDEN_SCOPED_SQL.test(stripped)) {
    throw new Error(
      'Role or transaction control statement is forbidden inside a scoped skill block',
    );
  }
}

/** Runs `work` inside BEGIN -> SET LOCAL ROLE -> set_config('request.jwt.claims') -> COMMIT. */
export async function runInSkillRoleTransaction<T>(
  conn: SkillSqlConnection,
  claims: SkillRunClaims,
  work: (tx: ScopedSkillSql) => Promise<T>,
): Promise<T> {
  if (!isSkillRoleName(claims.role)) {
    await conn.close().catch(() => {});
    throw new Error(`Refusing unknown skill role: ${String(claims.role)}`);
  }
  const frozenClaims = Object.freeze({ ...claims });
  let begun = false;
  try {
    await conn.query(SQL_BEGIN);
    begun = true;
    await conn.query(`set local role ${claims.role}`);
    await conn.query("select pg_catalog.set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(frozenClaims),
    ]);
    const scoped: ScopedSkillSql = {
      role: claims.role,
      claims: frozenClaims,
      async query<Row = Record<string, unknown>>(sql: string, params?: readonly unknown[]) {
        assertScopedSkillStatement(sql);
        return await conn.query<Row>(sql, params);
      },
    };
    const out = await work(scoped);
    await conn.query(SQL_COMMIT);
    begun = false;
    return out;
  } catch (err) {
    if (begun) await conn.query(SQL_ROLLBACK).catch(() => {});
    throw err;
  } finally {
    await conn.close().catch(() => {});
  }
}

export interface GiftsMatchSnapshot {
  donations: Array<{
    id: string;
    nonprofit_id: string;
    amount: number | string;
    deposit_date: string | null;
  }>;
  transactions: Array<{
    id: string;
    nonprofit_id: string;
    amount: number | string;
    transaction_date: string;
    reconciled_at: string | null;
  }>;
  team: Array<{
    profile_id: string;
    nonprofit_id: string;
    status: string;
    full_name: string | null;
  }>;
}

/** Scoped read of the exact columns granted to `phil_skill_gifts_match`. */
export async function readGiftsMatchSnapshot(tx: ScopedSkillSql): Promise<GiftsMatchSnapshot> {
  if (tx.role !== 'phil_skill_gifts_match') {
    throw new Error(`readGiftsMatchSnapshot requires phil_skill_gifts_match, got ${tx.role}`);
  }
  const [donations, transactions, team] = await Promise.all([
    tx.query<GiftsMatchSnapshot['donations'][number]>(
      'select id, nonprofit_id, amount, deposit_date from public.donations order by deposit_date desc nulls first limit 200',
    ),
    tx.query<GiftsMatchSnapshot['transactions'][number]>(
      'select id, nonprofit_id, amount, transaction_date, reconciled_at from public.financial_transactions order by transaction_date desc limit 200',
    ),
    tx.query<GiftsMatchSnapshot['team'][number]>(
      'select profile_id, nonprofit_id, status, full_name from public.nonprofit_team order by full_name asc nulls last limit 100',
    ),
  ]);
  return { donations: donations.rows, transactions: transactions.rows, team: team.rows };
}

export interface GiftsMatchMemberTaskInput {
  stepKey: string;
  nonprofitId: string;
  assignerProfileId: string;
  assigneeProfileId: string;
  title: string;
  body?: string | null;
  priority?: 'low' | 'normal' | 'high';
  dueDate?: string | null;
}

function isUniqueViolationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const r = err as { code?: unknown; sqlState?: unknown; message?: unknown };
  if (r.code === '23505' || r.sqlState === '23505') return true;
  return (
    typeof r.message === 'string' &&
    (r.message.includes('23505') || r.message.includes('nonprofit_member_tasks_pkey'))
  );
}

/** Inserts one teammate task for `phil_skill_gifts_match` without `RETURNING` (no SELECT grant). */
export async function insertGiftsMatchMemberTask(
  tx: ScopedSkillSql,
  input: GiftsMatchMemberTaskInput,
): Promise<{ taskId: string; duplicate: boolean }> {
  if (tx.role !== 'phil_skill_gifts_match') {
    throw new Error(`insertGiftsMatchMemberTask requires phil_skill_gifts_match, got ${tx.role}`);
  }
  const taskId = await uuidFromKey(input.stepKey);
  try {
    await tx.query(
      'insert into public.nonprofit_member_tasks (id, nonprofit_id, assigner_profile_id, assignee_profile_id, title, body, priority, due_date) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [
        taskId,
        input.nonprofitId,
        input.assignerProfileId,
        input.assigneeProfileId,
        input.title.trim().slice(0, 200),
        input.body ? input.body.trim().slice(0, 2000) : null,
        input.priority ?? 'normal',
        input.dueDate ?? null,
      ],
    );
    return { taskId, duplicate: false };
  } catch (err) {
    if (isUniqueViolationError(err)) return { taskId, duplicate: true };
    throw err;
  }
}

export interface SkillActionExecutionContext {
  skillRole: SkillRoleName;
  nonprofitId: string;
  actingUserId: string;
  runId: string;
  stepKey: string;
}

export type SkillActionExecutionOutcome =
  | { status: 'executed'; taskId: string; duplicate: boolean }
  | { status: 'fallback_to_stage'; reason: string }
  | { status: 'failed'; reason: string };

export type SkillActionExecutor = (
  action: TaskActionV1,
  ctx: SkillActionExecutionContext,
) => Promise<SkillActionExecutionOutcome>;

export interface CreateSkillRoleActionExecutorOptions {
  readEnv?: (key: string) => string | undefined;
  connect?: SkillConnectorFactory;
  nowMs?: () => number;
}

function parseMemberTaskArgs(args: Record<string, unknown>) {
  const rawAssignee =
    typeof args.assigneeProfileId === 'string'
      ? args.assigneeProfileId
      : typeof args.assignee_profile_id === 'string'
        ? args.assignee_profile_id
        : '';
  const assigneeProfileId = rawAssignee.trim().toLowerCase();
  const title = typeof args.title === 'string' ? args.title.trim() : '';
  if (!UUID_RE.test(assigneeProfileId) || !title) return null;
  const body = typeof args.body === 'string' && args.body.trim() ? args.body.trim() : null;
  const rawPriority =
    typeof args.priority === 'string' ? args.priority.trim().toLowerCase() : 'normal';
  const priority: 'low' | 'normal' | 'high' =
    rawPriority === 'low' || rawPriority === 'high' ? rawPriority : 'normal';
  const rawDue =
    typeof args.dueDate === 'string'
      ? args.dueDate.trim()
      : typeof args.due_date === 'string'
        ? args.due_date.trim()
        : '';
  return {
    assigneeProfileId,
    title,
    body,
    priority,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null,
  };
}

export function createSkillRoleActionExecutor(
  options: CreateSkillRoleActionExecutorOptions = {},
): SkillActionExecutor {
  return async (action, ctx) => {
    if (ctx.skillRole !== 'phil_skill_gifts_match' || action.target !== 'member-task-assign') {
      return { status: 'fallback_to_stage', reason: 'unsupported_skill_action' };
    }
    const parsedUrl = readRunnerDbUrl(options.readEnv);
    if (!parsedUrl.ok) return { status: 'fallback_to_stage', reason: parsedUrl.reason };
    if (!options.connect)
      return { status: 'fallback_to_stage', reason: 'runner_driver_unavailable' };
    const parsedArgs = parseMemberTaskArgs(action.args);
    if (!parsedArgs) return { status: 'failed', reason: 'invalid_member_task_args' };
    let claims: SkillRunClaims;
    try {
      claims = buildSkillRunClaims({
        role: ctx.skillRole,
        org: ctx.nonprofitId,
        runId: ctx.runId,
        assignerId: ctx.actingUserId,
        nowMs: options.nowMs ? options.nowMs() : Date.now(),
      });
    } catch {
      return { status: 'fallback_to_stage', reason: 'invalid_skill_claims' };
    }
    let conn: SkillSqlConnection;
    try {
      conn = await options.connect(parsedUrl);
    } catch {
      return { status: 'fallback_to_stage', reason: 'runner_connect_failed' };
    }
    try {
      const inserted = await runInSkillRoleTransaction(conn, claims, (tx) =>
        insertGiftsMatchMemberTask(tx, {
          stepKey: ctx.stepKey,
          nonprofitId: ctx.nonprofitId,
          assignerProfileId: ctx.actingUserId,
          assigneeProfileId: parsedArgs.assigneeProfileId,
          title: parsedArgs.title,
          body: parsedArgs.body,
          priority: parsedArgs.priority,
          dueDate: parsedArgs.dueDate,
        }),
      );
      return { status: 'executed', taskId: inserted.taskId, duplicate: inserted.duplicate };
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 120) : 'skill_write_failed';
      return { status: 'failed', reason: msg };
    }
  };
}
