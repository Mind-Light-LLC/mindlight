/**
 * Bounded, non-Turing-complete AST validator and lifecycle predicates for
 * `phil_monitors` (Edge / Deno).
 *
 * Security invariants:
 *   - Maximum AST depth: 3 (root = 1; e.g. `all` -> `any` -> `leaf` is depth 3).
 *   - Maximum leaf clauses: 12. Empty combinators (`all: []`, `any: []`) refused.
 *   - Prototype-pollution defense: custom prototypes and own keys naming
 *     `__proto__`, `constructor`, `prototype`, `toString`, or `valueOf` refused.
 *   - Closed allowlist of operators and per-stream field paths (`fields.ts`).
 *   - `coalesceWindowSeconds` bounded to integer `0..86400`.
 *
 * Pure module. Zero `any`, zero `eval`, zero dashes.
 */

import {
  ALLOWED_MONITOR_FIELDS_BY_STREAM,
  FORBIDDEN_MONITOR_KEYS,
  isAllowedMonitorField,
} from './fields.ts';
import {
  MONITOR_LEAF_OPERATORS,
  type MonitorLeafOperator,
  type MonitorLeafPredicate,
  type MonitorPredicate,
  type MonitorScalar,
  MONITOR_SOURCE_STREAMS,
  type MonitorSourceStream,
  type MonitorStatus,
  type MonitorTaskLevel,
  type MonitorValidationIssue,
  type ParseMonitorSpecResult,
  type PhilMonitorRow,
} from './types.ts';

export { ALLOWED_MONITOR_FIELDS_BY_STREAM, isAllowedMonitorField };

export const MAX_MONITOR_PREDICATE_DEPTH = 3;
export const MAX_MONITOR_PREDICATE_LEAVES = 12;
export const MAX_MONITOR_IN_VALUES = 50;
export const MIN_MONITOR_COALESCE_WINDOW_SECONDS = 0;
export const MAX_MONITOR_COALESCE_WINDOW_SECONDS = 86_400;
export const DEFAULT_MONITOR_COALESCE_WINDOW_SECONDS = 120;
export const MAX_DAYS_UNTIL_WINDOW = 365;

const SPEC_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'sourceStream',
  'predicate',
  'coalesceWindowSeconds',
  'expiresAt',
  'title',
  'instructions',
  'level',
  'allowedActions',
  'installId',
]);
const STREAM_SET: ReadonlySet<string> = new Set(MONITOR_SOURCE_STREAMS);
const OP_SET: ReadonlySet<string> = new Set(MONITOR_LEAF_OPERATORS);
const LEVEL_SET: ReadonlySet<string> = new Set<MonitorTaskLevel>(['suggest', 'approve', 'auto']);

const DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const ACTION_KEY_RE = /^[a-z][a-z0-9_.:-]{1,79}$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function findForbiddenOwnKey(obj: Record<string, unknown>): string | null {
  return Object.getOwnPropertyNames(obj).find((k) => FORBIDDEN_MONITOR_KEYS.has(k)) ?? null;
}

function isScalar(value: unknown): value is MonitorScalar {
  if (typeof value === 'string') return value.length <= 512;
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'boolean';
}

function pushIssue(
  issues: MonitorValidationIssue[],
  code: string,
  path: string,
  message: string,
): null {
  issues.push({ code, path, message });
  return null;
}

function validateLeaf(
  node: Record<string, unknown>,
  stream: MonitorSourceStream,
  path: string,
  issues: MonitorValidationIssue[],
): MonitorLeafPredicate | null {
  for (const k of Object.getOwnPropertyNames(node)) {
    if (k !== 'field' && k !== 'op' && k !== 'value') {
      return pushIssue(issues, 'unknown_predicate_key', `${path}.${k}`, `Unexpected key: ${k}`);
    }
  }
  const { field, op, value } = node;
  if (typeof field !== 'string') {
    return pushIssue(issues, 'invalid_field', `${path}.field`, 'Field must be string');
  }
  if (field.split('.').some((seg) => FORBIDDEN_MONITOR_KEYS.has(seg))) {
    return pushIssue(issues, 'forbidden_field_key', `${path}.field`, 'Forbidden field segment');
  }
  if (!isAllowedMonitorField(stream, field)) {
    return pushIssue(issues, 'disallowed_field', `${path}.field`, `Disallowed field '${field}'`);
  }
  if (typeof op !== 'string' || !OP_SET.has(op)) {
    return pushIssue(
      issues,
      'unknown_operator',
      `${path}.op`,
      `Unsupported operator: ${String(op)}`,
    );
  }

  const typedOp = op as MonitorLeafOperator;
  switch (typedOp) {
    case 'eq':
    case 'neq':
      return value === null || isScalar(value)
        ? { field, op: typedOp, value }
        : pushIssue(issues, 'invalid_value', `${path}.value`, `${typedOp} requires scalar or null`);
    case 'in': {
      if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MONITOR_IN_VALUES) {
        return pushIssue(issues, 'invalid_in_list', `${path}.value`, 'in requires 1..50 items');
      }
      return value.every(isScalar)
        ? { field, op: 'in', value: [...value] }
        : pushIssue(issues, 'invalid_in_item', `${path}.value`, 'in items must be scalar');
    }
    case 'gte':
    case 'lte': {
      if (typeof value === 'number' && Number.isFinite(value)) return { field, op: typedOp, value };
      if (
        typeof value === 'string' &&
        ISO_DATE_RE.test(value) &&
        !Number.isNaN(Date.parse(value))
      ) {
        return { field, op: typedOp, value };
      }
      return pushIssue(issues, 'invalid_range_value', `${path}.value`, 'Invalid range value');
    }
    case 'contains_ci':
      return typeof value === 'string' && value.trim().length > 0 && value.length <= 256
        ? { field, op: 'contains_ci', value }
        : pushIssue(issues, 'invalid_contains_value', `${path}.value`, 'Invalid contains_ci value');
    case 'sender_domain_eq': {
      if (typeof value !== 'string') {
        return pushIssue(issues, 'invalid_domain', `${path}.value`, 'Domain must be string');
      }
      const dom = value.trim().toLowerCase().replace(/^@/, '');
      return DOMAIN_RE.test(dom) && dom.length <= 253
        ? { field, op: 'sender_domain_eq', value: dom }
        : pushIssue(issues, 'invalid_domain', `${path}.value`, `Invalid domain: ${value}`);
    }
    case 'days_until_lte':
      return typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= MAX_DAYS_UNTIL_WINDOW
        ? { field, op: 'days_until_lte', value }
        : pushIssue(
            issues,
            'invalid_days_window',
            `${path}.value`,
            'Invalid days_until_lte window',
          );
  }
}

export function validateMonitorPredicate(
  raw: unknown,
  stream: MonitorSourceStream,
):
  | { ok: true; predicate: MonitorPredicate; leafCount: number }
  | { ok: false; issues: MonitorValidationIssue[] } {
  const issues: MonitorValidationIssue[] = [];
  let leafCount = 0;

  function walk(node: unknown, depth: number, path: string): MonitorPredicate | null {
    if (!isPlainRecord(node)) {
      return pushIssue(issues, 'invalid_predicate_node', path, 'Node must be plain object');
    }
    const badKey = findForbiddenOwnKey(node);
    if (badKey)
      return pushIssue(issues, 'forbidden_key', `${path}.${badKey}`, `Forbidden: ${badKey}`);
    if (depth > MAX_MONITOR_PREDICATE_DEPTH) {
      return pushIssue(issues, 'max_depth_exceeded', path, 'Max depth exceeded');
    }
    const keys = Object.getOwnPropertyNames(node);
    if (keys.length === 1 && (keys[0] === 'all' || keys[0] === 'any')) {
      const comb = keys[0];
      const list = node[comb];
      if (!Array.isArray(list) || list.length === 0) {
        return pushIssue(issues, 'empty_combinator', `${path}.${comb}`, 'Empty combinator');
      }
      if (list.length > MAX_MONITOR_PREDICATE_LEAVES) {
        return pushIssue(issues, 'max_leaves_exceeded', `${path}.${comb}`, 'Too many clauses');
      }
      const children: MonitorPredicate[] = [];
      for (let i = 0; i < list.length; i += 1) {
        const parsed = walk(list[i], depth + 1, `${path}.${comb}[${i}]`);
        if (parsed) children.push(parsed);
      }
      if (issues.length > 0) return null;
      return comb === 'all' ? { all: children } : { any: children };
    }
    leafCount += 1;
    if (leafCount > MAX_MONITOR_PREDICATE_LEAVES) {
      return pushIssue(issues, 'max_leaves_exceeded', path, 'Max leaves exceeded');
    }
    return validateLeaf(node, stream, path, issues);
  }

  const predicate = walk(raw, 1, 'predicate');
  return predicate && issues.length === 0
    ? { ok: true, predicate, leafCount }
    : { ok: false, issues };
}

export function parseMonitorSpec(raw: unknown): ParseMonitorSpecResult {
  if (!isPlainRecord(raw)) {
    return {
      ok: false,
      issues: [{ code: 'invalid_spec', path: 'spec', message: 'Plain object required' }],
    };
  }
  const badRoot = findForbiddenOwnKey(raw);
  if (badRoot) {
    return {
      ok: false,
      issues: [{ code: 'forbidden_key', path: `spec.${badRoot}`, message: badRoot }],
    };
  }
  const issues: MonitorValidationIssue[] = [];
  for (const key of Object.getOwnPropertyNames(raw)) {
    if (!SPEC_ALLOWED_KEYS.has(key)) pushIssue(issues, 'unknown_spec_key', `spec.${key}`, key);
  }
  if (typeof raw.sourceStream !== 'string' || !STREAM_SET.has(raw.sourceStream)) {
    pushIssue(issues, 'invalid_source_stream', 'spec.sourceStream', 'Invalid sourceStream');
    return { ok: false, issues };
  }
  const sourceStream = raw.sourceStream as MonitorSourceStream;
  const predRes = validateMonitorPredicate(raw.predicate, sourceStream);
  if (!predRes.ok) issues.push(...predRes.issues);

  let coalesceWindowSeconds = DEFAULT_MONITOR_COALESCE_WINDOW_SECONDS;
  if (raw.coalesceWindowSeconds !== undefined) {
    const cw = raw.coalesceWindowSeconds;
    if (
      typeof cw !== 'number' ||
      !Number.isInteger(cw) ||
      cw < MIN_MONITOR_COALESCE_WINDOW_SECONDS ||
      cw > MAX_MONITOR_COALESCE_WINDOW_SECONDS
    ) {
      pushIssue(
        issues,
        'invalid_coalesce_window',
        'spec.coalesceWindowSeconds',
        'Must be 0..86400',
      );
    } else coalesceWindowSeconds = cw;
  }

  let expiresAt: string | null = null;
  if (raw.expiresAt !== undefined && raw.expiresAt !== null) {
    if (
      typeof raw.expiresAt !== 'string' ||
      !ISO_DATE_RE.test(raw.expiresAt) ||
      Number.isNaN(Date.parse(raw.expiresAt))
    ) {
      pushIssue(issues, 'invalid_expires_at', 'spec.expiresAt', 'Must be ISO timestamp or null');
    } else expiresAt = new Date(Date.parse(raw.expiresAt)).toISOString();
  }

  let level: MonitorTaskLevel = 'suggest';
  if (raw.level !== undefined) {
    if (typeof raw.level !== 'string' || !LEVEL_SET.has(raw.level)) {
      pushIssue(issues, 'invalid_level', 'spec.level', 'Invalid level');
    } else level = raw.level as MonitorTaskLevel;
  }

  let title: string | undefined;
  if (raw.title !== undefined) {
    if (typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 200) {
      pushIssue(issues, 'invalid_title', 'spec.title', 'title must be 1..200 chars');
    } else title = raw.title.trim();
  }

  let instructions: string | undefined;
  if (raw.instructions !== undefined) {
    if (
      typeof raw.instructions !== 'string' ||
      !raw.instructions.trim() ||
      raw.instructions.length > 4000
    ) {
      pushIssue(
        issues,
        'invalid_instructions',
        'spec.instructions',
        'instructions must be 1..4000 chars',
      );
    } else instructions = raw.instructions.trim();
  }

  const allowedActions: string[] = [];
  if (raw.allowedActions !== undefined) {
    if (!Array.isArray(raw.allowedActions) || raw.allowedActions.length > 30) {
      pushIssue(issues, 'invalid_allowed_actions', 'spec.allowedActions', 'Max 30 action keys');
    } else {
      raw.allowedActions.forEach((act, i) => {
        if (typeof act !== 'string' || !ACTION_KEY_RE.test(act)) {
          pushIssue(
            issues,
            'invalid_action_key',
            `spec.allowedActions[${i}]`,
            'Invalid action key',
          );
        } else allowedActions.push(act);
      });
    }
  }

  let installId: string | null = null;
  if (raw.installId !== undefined && raw.installId !== null) {
    if (typeof raw.installId !== 'string' || !raw.installId.trim() || raw.installId.length > 120) {
      pushIssue(issues, 'invalid_install_id', 'spec.installId', 'Invalid installId');
    } else installId = raw.installId.trim();
  }

  if (issues.length > 0 || !predRes.ok) return { ok: false, issues };
  return {
    ok: true,
    spec: {
      sourceStream,
      predicate: predRes.predicate,
      coalesceWindowSeconds,
      expiresAt,
      ...(title !== undefined ? { title } : {}),
      ...(instructions !== undefined ? { instructions } : {}),
      level,
      allowedActions,
      installId,
    },
  };
}

export function isMonitorActiveAt(
  monitor: { readonly status: MonitorStatus; readonly expiresAt: string | null },
  now: Date,
): boolean {
  if (monitor.status !== 'active') return false;
  if (monitor.expiresAt === null) return true;
  const ms = Date.parse(monitor.expiresAt);
  return !Number.isNaN(ms) && ms > now.getTime();
}

export function isMonitorExpiredAt(
  monitor: { readonly status: MonitorStatus; readonly expiresAt: string | null },
  now: Date,
): boolean {
  if (monitor.status !== 'active' || monitor.expiresAt === null) return false;
  const ms = Date.parse(monitor.expiresAt);
  return Number.isNaN(ms) || ms <= now.getTime();
}

export function partitionMonitorsAt(
  monitors: readonly PhilMonitorRow[],
  now: Date,
): { readonly active: PhilMonitorRow[]; readonly expiredIds: string[] } {
  const active: PhilMonitorRow[] = [];
  const expiredIds: string[] = [];
  for (const m of monitors) {
    if (isMonitorExpiredAt(m, now)) expiredIds.push(m.id);
    else if (isMonitorActiveAt(m, now)) active.push(m);
  }
  return { active, expiredIds };
}
