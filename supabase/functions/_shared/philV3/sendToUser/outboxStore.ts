/**
 * Storage for the governed send record (Edge / Deno): `public.governed_actions`
 * rows with `action_verb = 'phil.send_to_user'`, behind a small interface so
 * every door and the outbox dispatcher's sweep are testable with a fake.
 *
 * The table is written by the service role only (20260928093927 lockdown) and
 * its lifecycle trigger binds the service role too: a row is born `approved`
 * or `policy_blocked`; `approved` moves to `executed` (with executed_at and
 * receipt_hash), `failed` or `cancelled`; nothing else moves. Every settle here
 * is conditional on `status = 'approved'`, so two writers cannot both settle
 * one row and a held row is never touched.
 *
 * No `any`, no em dashes.
 */

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { PHIL_SEND_VERB, type PhilSendRow } from './outbox.ts';

export type PhilSendStatus =
  'approved' | 'policy_blocked' | 'executed' | 'failed' | 'cancelled' | 'other';

export interface StoredPhilSend {
  id: string;
  status: PhilSendStatus;
  notBefore: string | null;
  createdAt: string | null;
}

export type PhilSendSettlement =
  | {
      status: 'executed';
      executedAt: string;
      remoteReferenceId: string | null;
      receiptHash: string;
      remoteAcknowledgement: Record<string, unknown>;
    }
  | { status: 'failed' | 'cancelled'; reason: string };

export interface PhilSendOutboxStore {
  /** Insert the row, or return the one already stored under its key. */
  open(row: PhilSendRow): Promise<StoredPhilSend>;
  /** Settle an approved row. False when it was not approved any more. */
  settle(id: string, settlement: PhilSendSettlement): Promise<boolean>;
  /** Approved sends created before `createdBefore`, oldest first. */
  listApproved(createdBefore: string, limit: number): Promise<StoredPhilSend[]>;
}

export const PHIL_SEND_OUTBOX_ENV = 'PHIL_SEND_OUTBOX' as const;

function defaultReadEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}

/**
 * Whether doors record their sends in `governed_actions`. Default OFF: the text
 * rails (`twilio_sms`, `photon_imessage`) need the governed_actions rails
 * migration applied first, and a proactive send refuses to go out without its
 * row. Turn on only after that migration reads APPLIED on production.
 */
export function isPhilSendOutboxEnabled(
  readEnv: (key: string) => string | undefined = defaultReadEnv,
): boolean {
  const raw = readEnv(PHIL_SEND_OUTBOX_ENV)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

const COLUMNS = 'id, status, parameters, created_at';
/** Insert once per (org, key); a retry reads the row the first attempt stored. */
const SEND_UPSERT = { onConflict: 'nonprofit_id,idempotency_key', ignoreDuplicates: true };

function readStatus(v: unknown): PhilSendStatus {
  return v === 'approved' ||
    v === 'policy_blocked' ||
    v === 'executed' ||
    v === 'failed' ||
    v === 'cancelled'
    ? v
    : 'other';
}

function toStored(raw: unknown): StoredPhilSend {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const params = (r.parameters && typeof r.parameters === 'object' ? r.parameters : {}) as Record<
    string,
    unknown
  >;
  return {
    id: String(r.id ?? ''),
    status: readStatus(r.status),
    notBefore: typeof params.not_before === 'string' ? params.not_before : null,
    createdAt: typeof r.created_at === 'string' ? r.created_at : null,
  };
}

export function createSupabasePhilSendOutboxStore(client: SupabaseClient): PhilSendOutboxStore {
  return {
    async open(row) {
      const { data, error } = await client
        .from('governed_actions')
        .upsert(row, SEND_UPSERT)
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw new Error(`governed_actions send insert failed: ${error.message}`);
      if (data) return toStored(data);
      const existing = await client
        .from('governed_actions')
        .select(COLUMNS)
        .eq('nonprofit_id', row.nonprofit_id)
        .eq('idempotency_key', row.idempotency_key)
        .maybeSingle();
      if (existing.error) {
        throw new Error(`governed_actions send lookup failed: ${existing.error.message}`);
      }
      if (!existing.data) throw new Error('governed_actions send row missing after upsert');
      return toStored(existing.data);
    },

    async settle(id, settlement) {
      const patch =
        settlement.status === 'executed'
          ? {
              status: 'executed',
              executed_at: settlement.executedAt,
              remote_reference_id: settlement.remoteReferenceId,
              receipt_hash: settlement.receiptHash,
              remote_acknowledgement: settlement.remoteAcknowledgement,
            }
          : { status: settlement.status, rejection_reason: settlement.reason };
      const { data, error } = await client
        .from('governed_actions')
        .update(patch)
        .eq('id', id)
        .eq('action_verb', PHIL_SEND_VERB)
        .eq('status', 'approved')
        .select('id');
      if (error) throw new Error(`governed_actions send settle failed: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    async listApproved(createdBefore, limit) {
      const { data, error } = await client
        .from('governed_actions')
        .select(COLUMNS)
        .eq('action_verb', PHIL_SEND_VERB)
        .eq('status', 'approved')
        .lt('created_at', createdBefore)
        .order('created_at', { ascending: true })
        .limit(limit);
      if (error) throw new Error(`governed_actions send sweep read failed: ${error.message}`);
      return (Array.isArray(data) ? data : []).map(toStored);
    },
  };
}

/**
 * The live store over a service-role client, or null when the outbox is off or
 * the function has no service credentials. The key is read by env name and
 * never logged.
 */
export function createPhilSendOutboxFromEnv(
  readEnv: (key: string) => string | undefined = defaultReadEnv,
): PhilSendOutboxStore | null {
  if (!isPhilSendOutboxEnabled(readEnv)) return null;
  const url = readEnv('SUPABASE_URL') ?? '';
  const key = readEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !key) return null;
  return createSupabasePhilSendOutboxStore(
    createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
}
