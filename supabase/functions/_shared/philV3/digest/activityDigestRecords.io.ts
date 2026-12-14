/**
 * Shared read helpers for the digest, plus the reads over gifts, recurring
 * gifts, transactions, service events and events (Edge / Deno runtime). The
 * caller only invokes a read for a workspace the asker may see; see
 * `activityDigest.io.ts` for the access rule and the grants and Phil reads.
 * Every read is org-filtered, capped and fail-soft. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  ACTIVITY_DIGEST_LIMITS,
  type DigestEventRow,
  type DigestGiftRow,
  type DigestSource,
  type DigestStampedRow,
  type DigestTransactionRow,
  emptySource,
  EVENT_LOOKAHEAD_DAYS,
  LAPSED_SERIES_STATUSES,
} from './activityDigest.port.ts';

export type Row = Record<string, unknown>;
export type Read = PromiseLike<{ data: unknown; error: unknown }>;

export const DAY_MS = 86_400_000;

export function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export function strOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v : null;
}

export async function settle<T>(
  read: () => Read,
  map: (row: Row) => T | null,
): Promise<DigestSource<T>> {
  try {
    const { data, error } = await read();
    if (error || !Array.isArray(data)) return emptySource();
    const rows = (data as Row[]).map(map).filter((row): row is T => row !== null);
    return { rows, capped: data.length >= ACTIVITY_DIGEST_LIMITS.readLimit };
  } catch {
    return emptySource();
  }
}

export const skip = <T>(): Promise<DigestSource<T>> => Promise.resolve(emptySource<T>());
export interface Ctx {
  client: SupabaseClient;
  org: string;
  userId: string | null;
  since: string;
  now: string;
  limit: number;
}

export function readGifts(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('donations')
        .select('id, amount, currency, created_at, donor_name, is_anonymous')
        .eq('nonprofit_id', c.org)
        .eq('status', 'completed')
        .gte('created_at', c.since)
        .order('created_at', { ascending: false })
        .limit(c.limit),
    (r): DigestGiftRow => ({
      id: str(r.id),
      amount: Number(r.amount),
      currency: strOrNull(r.currency),
      createdAt: str(r.created_at),
      // An anonymous gift is counted and summed, never named.
      donorName: r.is_anonymous === true ? null : strOrNull(r.donor_name),
    }),
  );
}

export function readLapsedSeries(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('recurring_giving_series')
        .select('id, updated_at')
        .eq('nonprofit_id', c.org)
        .in('status', [...LAPSED_SERIES_STATUSES])
        .gte('updated_at', c.since)
        .order('updated_at', { ascending: false })
        .limit(c.limit),
    (r): DigestStampedRow => ({ id: str(r.id), at: str(r.updated_at), by: null }),
  );
}

export function readTransactions(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('financial_transactions')
        .select('id, category, created_at')
        .eq('nonprofit_id', c.org)
        .gte('created_at', c.since)
        .order('created_at', { ascending: false })
        .limit(c.limit),
    (r): DigestTransactionRow => ({
      id: str(r.id),
      createdAt: str(r.created_at),
      category: strOrNull(r.category),
    }),
  );
}

export function readServices(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('service_events')
        .select('id, occurred_at, recorded_by')
        .eq('nonprofit_id', c.org)
        .is('deleted_at', null)
        .gte('occurred_at', c.since)
        .lte('occurred_at', c.now)
        .order('occurred_at', { ascending: false })
        .limit(c.limit),
    (r): DigestStampedRow => ({
      id: str(r.id),
      at: str(r.occurred_at),
      by: strOrNull(r.recorded_by),
    }),
  );
}

export function readEvents(c: Ctx, nowAt: Date) {
  const until = new Date(nowAt.getTime() + EVENT_LOOKAHEAD_DAYS * DAY_MS).toISOString();
  return settle(
    () =>
      c.client
        .from('nonprofit_events')
        .select('id, title, event_date, closed_out_at')
        .eq('nonprofit_id', c.org)
        .gte('event_date', c.since)
        .lte('event_date', until)
        .order('event_date', { ascending: true })
        .limit(c.limit),
    (r): DigestEventRow => ({
      id: str(r.id),
      title: str(r.title),
      eventDate: str(r.event_date),
      closedOutAt: strOrNull(r.closed_out_at),
    }),
  );
}

/** Teammate names for the people the rows name (decision #6: Phil may name teammates). */
