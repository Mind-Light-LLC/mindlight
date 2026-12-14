/**
 * Writes one `public.api_request_log` row per REST call whose credential
 * resolved to an organization (migration 20261125191741_api_request_log.sql),
 * and one structured line to the function log for every call.
 *
 * Fail-soft by contract: the handler already swallows a throw, and this never
 * throws in the first place. A request that resolved no organization has no
 * owner to show it to, so it is logged to the function log only.
 *
 * No `any`. No em dashes.
 */

import type { RequestLogEntry } from './handler.ts';

/** The insert this module needs, so tests never touch a database. */
export type InsertRequestRow = (row: Record<string, unknown>) => Promise<{ error: unknown }>;

export function requestLogRow(entry: RequestLogEntry): Record<string, unknown> | null {
  if (!entry.nonprofitId) return null;
  if (entry.method !== 'GET' && entry.method !== 'POST') return null;
  return {
    nonprofit_id: entry.nonprofitId,
    request_id: entry.requestId,
    method: entry.method,
    route: entry.route,
    capability: entry.capability,
    status: entry.status,
    latency_ms: entry.latencyMs,
    rows_returned: entry.rowsReturned,
    credential_kind: entry.credentialKind,
    credential_id: entry.credentialId,
  };
}

export function createRequestLogger(
  insert: InsertRequestRow,
  line: (text: string) => void = console.log,
): (entry: RequestLogEntry) => Promise<void> {
  return async (entry) => {
    line(JSON.stringify({ event: 'api_request', ...entry }));
    const row = requestLogRow(entry);
    if (!row) return;
    try {
      const { error } = await insert(row);
      if (error)
        line(JSON.stringify({ event: 'api_request_log_failed', requestId: entry.requestId }));
    } catch {
      line(JSON.stringify({ event: 'api_request_log_failed', requestId: entry.requestId }));
    }
  };
}
