/**
 * Supabase-backed WebhookEventsStore over public.stripe_webhook_events.
 *
 * Thin glue (mirrors the phil-outcome-recorder lib/supabaseStore pattern):
 * the logic in webhookObservability.ts is tested against a fake store; this
 * module only translates the store interface to supabase-js calls.
 *
 * Tolerates the pre-migration window: if the status/failure_count columns do
 * not exist yet (migration 20260610..._stripe_webhook_events_status not
 * applied), fetchEvent degrades to the legacy event_id-only lookup and treats
 * any existing row as processed, which is exactly the old dedup behavior.
 *
 * Never throws: faults surface as null (fetch) or { error } (upsert) so the
 * webhook handler keeps full control of the HTTP response.
 *
 * No `any`. Strict Deno.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type {
  WebhookEventStatusRow,
  WebhookEventUpsertRow,
  WebhookEventsStore,
} from './webhookObservability.ts';

const TABLE = 'stripe_webhook_events';

function normalizeStatus(value: unknown): 'processed' | 'failed' {
  return value === 'failed' ? 'failed' : 'processed';
}

function normalizeFailureCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function createSupabaseWebhookEventsStore(client: SupabaseClient): WebhookEventsStore {
  return {
    async fetchEvent(eventId: string): Promise<WebhookEventStatusRow | null> {
      try {
        const { data, error } = await client
          .from(TABLE)
          .select('event_id, status, failure_count')
          .eq('event_id', eventId)
          .maybeSingle();
        if (!error && data) {
          const row = data as Record<string, unknown>;
          return {
            event_id: String(row.event_id ?? eventId),
            status: normalizeStatus(row.status),
            failure_count: normalizeFailureCount(row.failure_count),
          };
        }
        if (!error) return null;

        // Pre-migration degrade: the status columns may not exist yet.
        // Fall back to the legacy lookup; an existing row means processed.
        const legacy = await client
          .from(TABLE)
          .select('event_id')
          .eq('event_id', eventId)
          .maybeSingle();
        if (!legacy.error && legacy.data) {
          return { event_id: eventId, status: 'processed', failure_count: 0 };
        }
        return null;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'unknown error';
        console.error(`[STRIPE-WEBHOOK] event lookup failed: ${message}`);
        return null;
      }
    },

    async upsertEvent(row: WebhookEventUpsertRow): Promise<{ error: { message: string } | null }> {
      try {
        const { error } = await client.from(TABLE).upsert(row, { onConflict: 'event_id' });
        return { error: error ? { message: error.message } : null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'unknown error';
        return { error: { message } };
      }
    },
  };
}
