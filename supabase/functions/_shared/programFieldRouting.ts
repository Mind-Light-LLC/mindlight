// ═══════════════════════════════════════════════════════════════════════════
// PROGRAM FIELD ROUTING — resolve an inbound phone to a program/module route
// ═══════════════════════════════════════════════════════════════════════════
// The persistent, org-owned successor to the mms-inventory env route map. Given
// the `From` number on an inbound message, it looks up the ACTIVE enrollment in
// public.program_field_channels and returns where the message belongs: the
// nonprofit, the program, and (optionally) the target surface module + type.
//
// Read with the SERVICE ROLE, so RLS is bypassed — this module trusts only the
// `active`/`deleted_at` flags and the unique-active-phone index. The calling
// Edge function remains the validator for any write (as inventoryWrite.ts is).
//
// It is intentionally module-agnostic: it returns moduleType so each inbound
// handler decides what it can accept. Today only inventory_catalog has a handler
// (mms-inventory); other module types resolve fine but the handler declines
// them honestly until their inbound path exists.
//
// Deno runtime. No import of app `src/`.
// ═══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { buildFieldWorkerPhilScope, type PhilActorScope } from './philChannel.ts';

export type FieldRoute = {
  channelId: string;
  nonprofitId: string;
  programId: string;
  moduleId: string | null;
  moduleType: string | null;
  workerName: string;
  channel: string;
  /** Shared Phil principal and program scope; no phone or model-derived authority. */
  philScope: PhilActorScope;
};

/** Strip a whatsapp: prefix and any non E.164 characters, lowercased. */
export function normalizeE164(raw: string): string {
  return raw
    .replace('whatsapp:', '')
    .trim()
    .replace(/[^\d+]/g, '');
}

type ChannelRow = {
  id?: unknown;
  nonprofit_id?: unknown;
  program_id?: unknown;
  module_id?: unknown;
  module_type?: unknown;
  worker_name?: unknown;
  channel?: unknown;
};

/** Map a DB row to a FieldRoute, or null if required fields are missing. Pure. */
export function mapChannelRow(row: ChannelRow | null | undefined): FieldRoute | null {
  if (!row || typeof row !== 'object') return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const nonprofitId = typeof row.nonprofit_id === 'string' ? row.nonprofit_id.trim() : '';
  const programId = typeof row.program_id === 'string' ? row.program_id.trim() : '';
  if (!id || !nonprofitId || !programId) return null;
  const channel =
    row.channel == null
      ? 'sms'
      : typeof row.channel === 'string'
        ? row.channel.trim().toLowerCase()
        : '';
  if (!['sms', 'mms', 'whatsapp'].includes(channel)) return null;
  return {
    channelId: id,
    nonprofitId,
    programId,
    moduleId: typeof row.module_id === 'string' ? row.module_id : null,
    moduleType: typeof row.module_type === 'string' ? row.module_type : null,
    workerName: typeof row.worker_name === 'string' ? row.worker_name : '',
    channel,
    philScope: buildFieldWorkerPhilScope({
      enrollmentId: id,
      nonprofitId,
      programId,
    }),
  };
}

/**
 * Resolve an inbound phone to its active field-channel enrollment. Returns null
 * for an unknown/inactive/soft-deleted number so the caller never writes to the
 * wrong workspace. Uses maybeSingle so a stray duplicate never throws (the
 * unique-active-phone index makes duplicates impossible, but be defensive).
 */
export async function resolveFieldRoute(
  supabase: SupabaseClient,
  fromPhone: string,
): Promise<FieldRoute | null> {
  const phone = normalizeE164(fromPhone);
  if (!phone) return null;
  const { data, error } = await supabase
    .from('program_field_channels')
    .select('id, nonprofit_id, program_id, module_id, module_type, worker_name, channel')
    .eq('active', true)
    .is('deleted_at', null)
    .ilike('phone_e164', phone)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return mapChannelRow(data as ChannelRow);
}

export type FieldMessageLog = {
  nonprofitId: string;
  programId: string | null;
  channelId: string | null;
  direction: 'inbound' | 'outbound';
  phone: string;
  channel?: string;
  body?: string | null;
  mediaUrl?: string | null;
  resultKind?: string | null;
  resultRecordId?: string | null;
  status?: string | null;
  sourceSystem?: string;
};

/**
 * Best-effort append to public.program_field_messages (the field inbox / audit
 * trail) and a touch of the channel's last_message_at. Never throws into the
 * webhook path: a logging failure must not drop a real message reply.
 *
 * Returns the new message id, or null when the insert did not happen. Callers
 * that only want the audit trail can keep ignoring the return; the id exists so a
 * proposal can point back at the message that produced it.
 */
export async function logFieldMessage(
  supabase: SupabaseClient,
  entry: FieldMessageLog,
): Promise<string | null> {
  try {
    const { data } = await supabase
      .from('program_field_messages')
      .insert({
        nonprofit_id: entry.nonprofitId,
        program_id: entry.programId,
        channel_id: entry.channelId,
        direction: entry.direction,
        phone_e164: normalizeE164(entry.phone),
        channel: entry.channel ?? 'sms',
        body: entry.body ?? null,
        media_url: entry.mediaUrl ?? null,
        result_kind: entry.resultKind ?? null,
        result_record_id: entry.resultRecordId ?? null,
        status: entry.status ?? null,
        source_system: entry.sourceSystem ?? 'twilio',
      })
      .select('id')
      .maybeSingle();
    if (entry.channelId) {
      await supabase
        .from('program_field_channels')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', entry.channelId);
    }
    const id = data && typeof data === 'object' ? (data as { id?: unknown }).id : null;
    return typeof id === 'string' ? id : null;
  } catch (_err) {
    // swallow: logging is never allowed to break message handling
    return null;
  }
}

/** Standard carrier opt-out / opt-in / help keywords (TCPA compliance). */
export const STOP_KEYWORDS = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'];
export const START_KEYWORDS = ['START', 'UNSTOP', 'YES'];
export const HELP_KEYWORDS = ['HELP', 'INFO'];

export type KeywordIntent = 'stop' | 'start' | 'help' | null;

/** Classify a message body as an opt-out/opt-in/help keyword, or null. */
export function classifyKeyword(body: string): KeywordIntent {
  const kw = body.trim().toUpperCase();
  if (STOP_KEYWORDS.includes(kw)) return 'stop';
  if (START_KEYWORDS.includes(kw)) return 'start';
  if (HELP_KEYWORDS.includes(kw)) return 'help';
  return null;
}
