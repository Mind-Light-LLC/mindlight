/**
 * Strict per-stream field allowlists and forbidden prototype-pollution keys
 * for `phil_monitors` predicate ASTs (Edge / Deno).
 *
 * Pure module. Zero `any`, zero dashes.
 */

import type { MonitorSourceStream } from './types.ts';

export const FORBIDDEN_MONITOR_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
]);

const ENVELOPE_FIELDS = [
  'event_type',
  'eventType',
  'aggregate_type',
  'aggregateType',
  'aggregate_id',
  'aggregateId',
  'occurred_at',
  'occurredAt',
] as const;

function buildFieldAllowlist(spaceSeparated: string): ReadonlySet<string> {
  const set = new Set<string>(ENVELOPE_FIELDS);
  for (const field of spaceSeparated.trim().split(/\s+/)) {
    if (!field) continue;
    set.add(field);
    set.add(`payload.${field}`);
  }
  return set;
}

export const ALLOWED_MONITOR_FIELDS_BY_STREAM: Readonly<
  Record<MonitorSourceStream, ReadonlySet<string>>
> = {
  trail: buildFieldAllowlist(
    'due_at dueAt expires_at deadline status kind category amount amount_cents currency live_arrival program_id grant_id fund_id case_id sender from subject provider direction',
  ),
  inbound_email: buildFieldAllowlist(
    'sender from from_email sender_email reply_to recipient to to_email subject snippet body_preview thread_id message_id has_attachments label',
  ),
  inbound_sms: buildFieldAllowlist(
    'sender from from_phone to to_phone body body_preview case_id confidential',
  ),
  connector_sync: buildFieldAllowlist(
    'provider connector_key status sync_status records_synced error_code direction due_at',
  ),
  case_verification: buildFieldAllowlist(
    'due_at dueAt expires_at expiresAt good_through recertification_due_at status verification_status income_band household_size program_id case_id confidential source',
  ),
  schedule: buildFieldAllowlist(
    'due_at dueAt expires_at expiresAt deadline trigger status kind amount amount_cents program_id grant_id fund_id case_id',
  ),
};

export function isAllowedMonitorField(stream: MonitorSourceStream, field: string): boolean {
  if (!field || field.length > 64) return false;
  const parts = field.split('.');
  if (parts.length < 1 || parts.length > 2) return false;
  if (parts.some((seg) => !seg || FORBIDDEN_MONITOR_KEYS.has(seg))) return false;
  return ALLOWED_MONITOR_FIELDS_BY_STREAM[stream]?.has(field) === true;
}
