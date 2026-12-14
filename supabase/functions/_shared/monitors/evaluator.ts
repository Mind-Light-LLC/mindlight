/**
 * Deterministic, bounded AST evaluator for `phil_monitors` (Edge / Deno).
 *
 * Evaluates validated `MonitorPredicate` trees against normalized Trail, inbound
 * message, connector sync, case verification, and schedule scan envelopes.
 * Never uses `eval`, `new Function`, regex compilation on untrusted input, or
 * prototype-chain property lookups.
 *
 * Pure module. Zero `any`, zero dashes.
 */

import { isMonitorActiveAt, validateMonitorPredicate } from './schema.ts';
import type {
  MonitorEventEnvelope,
  MonitorLeafPredicate,
  MonitorPredicate,
  MonitorScalar,
  MonitorSourceStream,
  PhilMonitorRow,
} from './types.ts';

const DAY_MS = 24 * 60 * 60_000;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function ownProp(obj: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/**
 * Extracts and normalizes the sender email domain from a header or address string
 * (`"Jane Doe <jane@AcmeCorp.com>"` -> `"acmecorp.com"`).
 * Rejects malformed or multi-angle spoofed inputs.
 */
export function extractSenderDomain(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 320) return null;

  let candidate = trimmed;
  const openIdx = trimmed.indexOf('<');
  const closeIdx = trimmed.indexOf('>');
  if (openIdx !== -1 || closeIdx !== -1) {
    if (
      openIdx === -1 ||
      closeIdx === -1 ||
      closeIdx < openIdx ||
      trimmed.indexOf('<', openIdx + 1) !== -1 ||
      trimmed.indexOf('>', closeIdx + 1) !== -1
    ) {
      return null;
    }
    candidate = trimmed.slice(openIdx + 1, closeIdx).trim();
  }

  const parts = candidate.split('@');
  if (parts.length !== 2) return null;
  const [local, domainRaw] = parts;
  if (!local || /\s/.test(local)) return null;
  const domain = domainRaw.toLowerCase();
  if (!DOMAIN_RE.test(domain) || domain.length > 253) return null;
  return domain;
}

function parseIsoInstantMs(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = DATE_ONLY_RE.test(trimmed) ? `${trimmed}T23:59:59.999Z` : trimmed;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : ms;
}

function resolveEnvelopeField(event: MonitorEventEnvelope, field: string): unknown {
  if (field.startsWith('payload.')) {
    const key = field.slice('payload.'.length);
    return ownProp(event.payload, key);
  }
  switch (field) {
    case 'event_type':
    case 'eventType':
      return event.eventType;
    case 'aggregate_type':
    case 'aggregateType':
      return event.aggregateType;
    case 'aggregate_id':
    case 'aggregateId':
      return event.aggregateId;
    case 'occurred_at':
    case 'occurredAt':
      return event.occurredAt;
    case 'due_at':
    case 'dueAt':
      return (
        event.dueAt ??
        ownProp(event.payload, 'due_at') ??
        ownProp(event.payload, 'dueAt') ??
        ownProp(event.payload, 'expires_at')
      );
    case 'expires_at':
    case 'expiresAt':
      return (
        ownProp(event.payload, 'expires_at') ??
        ownProp(event.payload, 'expiresAt') ??
        event.dueAt ??
        ownProp(event.payload, 'due_at')
      );
    default: {
      const direct = ownProp(event.payload, field);
      return direct;
    }
  }
}

function evaluateLeaf(
  clause: MonitorLeafPredicate,
  event: MonitorEventEnvelope,
  now: Date,
): boolean {
  const actual = resolveEnvelopeField(event, clause.field);
  switch (clause.op) {
    case 'eq':
      return actual === clause.value;
    case 'neq':
      if (actual === undefined) return false;
      return actual !== clause.value;
    case 'in':
      if (actual === undefined || actual === null) return false;
      return (clause.value as readonly unknown[]).includes(actual as MonitorScalar);
    case 'gte': {
      if (typeof clause.value === 'number') {
        return typeof actual === 'number' && Number.isFinite(actual) && actual >= clause.value;
      }
      const actualMs = parseIsoInstantMs(actual);
      const targetMs = parseIsoInstantMs(clause.value);
      return actualMs !== null && targetMs !== null && actualMs >= targetMs;
    }
    case 'lte': {
      if (typeof clause.value === 'number') {
        return typeof actual === 'number' && Number.isFinite(actual) && actual <= clause.value;
      }
      const actualMs = parseIsoInstantMs(actual);
      const targetMs = parseIsoInstantMs(clause.value);
      return actualMs !== null && targetMs !== null && actualMs <= targetMs;
    }
    case 'contains_ci':
      return (
        typeof actual === 'string' && actual.toLowerCase().includes(clause.value.toLowerCase())
      );
    case 'sender_domain_eq': {
      if (typeof actual !== 'string') return false;
      const domain = extractSenderDomain(actual);
      return domain !== null && domain === clause.value.toLowerCase();
    }
    case 'days_until_lte': {
      const targetMs = parseIsoInstantMs(actual);
      if (targetMs === null) return false;
      const deltaMs = targetMs - now.getTime();
      if (deltaMs < 0) return false;
      return deltaMs / DAY_MS <= clause.value;
    }
  }
}

export function inferMonitorSourceStream(event: MonitorEventEnvelope): MonitorSourceStream {
  if (event.sourceStream) return event.sourceStream;
  const et = event.eventType.toLowerCase();
  const at = event.aggregateType.toLowerCase();
  if (
    et.startsWith('inbound_email.') ||
    et === 'email.received' ||
    et === 'email.inbound' ||
    at === 'inbound_email' ||
    at === 'email_message'
  ) {
    return 'inbound_email';
  }
  if (
    et.startsWith('inbound_sms.') ||
    et === 'sms.received' ||
    et === 'sms.inbound' ||
    at === 'inbound_sms' ||
    at === 'sms_message'
  ) {
    return 'inbound_sms';
  }
  if (
    et.startsWith('connector_sync.') ||
    et.startsWith('connector.') ||
    et.startsWith('sync.') ||
    at === 'connector_sync' ||
    at === 'connector'
  ) {
    return 'connector_sync';
  }
  if (
    et.startsWith('case_verification.') ||
    et.startsWith('verification.') ||
    et.startsWith('eligibility.') ||
    at === 'case_verification' ||
    at === 'eligibility_verification'
  ) {
    return 'case_verification';
  }
  if (event.kind === 'scan') {
    return 'schedule';
  }
  return 'trail';
}

export function matchesMonitorSourceStream(
  monitorStream: MonitorSourceStream,
  event: MonitorEventEnvelope,
): boolean {
  const inferred = inferMonitorSourceStream(event);
  if (monitorStream === 'trail') {
    return event.kind === 'trail' || (event.kind === 'direct' && inferred === 'trail');
  }
  return inferred === monitorStream;
}

/** Evaluates an already-validated `MonitorPredicate` AST against an event envelope. */
export function evaluateMonitorPredicate(
  predicate: MonitorPredicate,
  event: MonitorEventEnvelope,
  now: Date,
): boolean {
  if ('all' in predicate) {
    return predicate.all.every((child) => evaluateMonitorPredicate(child, event, now));
  }
  if ('any' in predicate) {
    return predicate.any.some((child) => evaluateMonitorPredicate(child, event, now));
  }
  return evaluateLeaf(predicate, event, now);
}

/**
 * Evaluates a `PhilMonitorRow` against an event at `now`.
 * Fails closed if the monitor is inactive, past its `expiresAt` TTL, mismatches
 * `sourceStream`, or carries an invalid/unbounded predicate AST.
 */
export function evaluateMonitor(
  monitor: PhilMonitorRow,
  event: MonitorEventEnvelope,
  now: Date,
): boolean {
  if (!isMonitorActiveAt(monitor, now)) return false;
  if (!matchesMonitorSourceStream(monitor.sourceStream, event)) return false;
  const validated = validateMonitorPredicate(monitor.predicate, monitor.sourceStream);
  if (!validated.ok) return false;
  return evaluateMonitorPredicate(validated.predicate, event, now);
}
