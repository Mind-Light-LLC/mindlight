/**
 * The governed send record (pure): one `public.governed_actions` row per
 * message Phil sends to a person, on every door.
 *
 * Every door (web chat, a text-channel reply, a background result posted to
 * the thread, a notice by iMessage, SMS or email) records what it sent here,
 * under the verb `phil.send_to_user`, with the verdict of the one check
 * (`decideSend` in gate.ts). A send the check refuses is born `policy_blocked`
 * and never changes. A send it defers is born `approved` with a `not_before`
 * and is not sent before then. A send that goes out walks `approved ->
 * executed` with a receipt hash, or `approved -> failed` / `cancelled`.
 *
 * NO PII. `governed_actions` is append-only and its `parameters` freeze once a
 * row is approved, so they can never be redacted later. The row carries a
 * SHA-256 of the words and their length, never the words, the phone number or
 * the email address. The words stay where each door already keeps them (the
 * thread, `phil_notifications`), under the redaction those stores already have.
 *
 * Domain fact, not a model fact. No I/O beyond `crypto.subtle`, no `any`, no
 * em dashes.
 */

import type { SendExpects } from './types.ts';

export const PHIL_SEND_VERB = 'phil.send_to_user' as const;

/**
 * Phil acting as a principal on `governed_actions` when it sends to a person.
 * There is no principals table; this fixed id names that internal agent, as
 * `OUTBOX_DISPATCHER_PRINCIPAL_ID` names the dispatcher.
 */
export const PHIL_SEND_PRINCIPAL_ID = '0b7a0a5e-0000-4000-8000-000000000002';

/** Where the message left from. */
export type PhilSendDoor = 'web_chat' | 'channel_reply' | 'thread_post' | 'notify';

/** The surface the person reads it on. `inbox` is the thread, `web` the live chat. */
export type PhilSendChannel = 'inbox' | 'web' | 'imessage' | 'sms' | 'whatsapp' | 'email';

/**
 * The execution rail. `twilio_sms` and `photon_imessage` need the
 * governed_actions rails migration before a row can carry them; until then the
 * outbox stays off (`PHIL_SEND_OUTBOX`), see governedSend.ts.
 */
export type PhilSendRail = 'internal_db' | 'resend_email' | 'twilio_sms' | 'photon_imessage';

export function railFor(channel: PhilSendChannel): PhilSendRail {
  switch (channel) {
    case 'email':
      return 'resend_email';
    case 'sms':
    case 'whatsapp':
      return 'twilio_sms';
    case 'imessage':
      return 'photon_imessage';
    default:
      return 'internal_db';
  }
}

/** True for doors that leave the product: text and email. */
export const isExternalChannel = (channel: PhilSendChannel): boolean =>
  channel === 'imessage' || channel === 'sms' || channel === 'whatsapp' || channel === 'email';

/** The one check's verdict for one send on one channel. */
export type SendDecision =
  | { verdict: 'send' }
  | { verdict: 'defer'; notBefore: string; reason: string }
  | { verdict: 'refuse'; reason: string };

/** One send a door is about to make. `content` is hashed, never stored. */
export interface PhilSendRequest {
  door: PhilSendDoor;
  channel: PhilSendChannel;
  nonprofitId: string;
  recipientUserId: string;
  /** Unique per (send, channel) within the org, e.g. `notify:<noticeId>:sms`. */
  idempotencyKey: string;
  content: string;
  expects?: SendExpects;
  conversationId?: string | null;
  /** The record the words live in: a notice id, a thread id, a turn id. */
  sourceRecordId?: string | null;
  workItemId?: string | null;
}

export type PhilSendRowStatus = 'approved' | 'policy_blocked';

/** The governed_actions insert for one send. Column names match the table. */
export interface PhilSendRow {
  nonprofit_id: string;
  principal_type: 'internal_agent';
  principal_id: string;
  conversation_id: string | null;
  action_verb: typeof PHIL_SEND_VERB;
  parameters: Record<string, unknown>;
  policy_jurisdiction: string;
  policy_evaluation: Record<string, unknown>;
  status: PhilSendRowStatus;
  approval_tier: 'autonomous_green';
  approved_by: null;
  approved_at: null;
  rejection_reason: string | null;
  execution_rail: PhilSendRail;
  idempotency_key: string;
  source_system: 'phil_send';
  source_record_id: string | null;
}

export interface ContentDigest {
  sha256: string;
  chars: number;
}

export async function digestContent(text: string): Promise<ContentDigest> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
  return { sha256: hex, chars: text.length };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrNull = (v: string | null | undefined): string | null =>
  typeof v === 'string' && UUID.test(v) ? v : null;

/** Keys longer than this are cut: the unique index is on (nonprofit_id, key). */
export const IDEMPOTENCY_KEY_MAX = 200;

export function buildPhilSendRow(
  request: PhilSendRequest,
  decision: SendDecision,
  digest: ContentDigest,
): PhilSendRow {
  const refused = decision.verdict === 'refuse';
  const notBefore = decision.verdict === 'defer' ? decision.notBefore : null;
  return {
    nonprofit_id: request.nonprofitId,
    principal_type: 'internal_agent',
    principal_id: PHIL_SEND_PRINCIPAL_ID,
    conversation_id: uuidOrNull(request.conversationId),
    action_verb: PHIL_SEND_VERB,
    parameters: {
      door: request.door,
      channel: request.channel,
      recipient_user_id: request.recipientUserId,
      content_sha256: digest.sha256,
      content_chars: digest.chars,
      expects: request.expects ?? 'none',
      work_item_id: request.workItemId ?? null,
      not_before: notBefore,
    },
    policy_jurisdiction: 'US',
    policy_evaluation: {
      gate: 'send_to_user',
      verdict: decision.verdict,
      reason: decision.verdict === 'send' ? null : decision.reason,
      not_before: notBefore,
    },
    status: refused ? 'policy_blocked' : 'approved',
    approval_tier: 'autonomous_green',
    approved_by: null,
    approved_at: null,
    rejection_reason: refused ? decision.reason : null,
    execution_rail: railFor(request.channel),
    idempotency_key: request.idempotencyKey.slice(0, IDEMPOTENCY_KEY_MAX),
    source_system: 'phil_send',
    source_record_id: request.sourceRecordId ?? null,
  };
}

/** What the receipt hash covers once a send executes. */
export interface PhilSendReceipt {
  action_verb: typeof PHIL_SEND_VERB;
  nonprofit_id: string;
  principal: { type: 'internal_agent'; id: string };
  door: string;
  channel: string;
  content_sha256: string;
  execution: { rail: PhilSendRail; remote_reference_id: string | null; executed_at: string };
  idempotency_key: string;
}

export function buildPhilSendReceipt(
  row: PhilSendRow,
  remote: { referenceId: string | null; executedAt: string },
): PhilSendReceipt {
  return {
    action_verb: row.action_verb,
    nonprofit_id: row.nonprofit_id,
    principal: { type: row.principal_type, id: row.principal_id },
    door: String(row.parameters.door),
    channel: String(row.parameters.channel),
    content_sha256: String(row.parameters.content_sha256),
    execution: {
      rail: row.execution_rail,
      remote_reference_id: remote.referenceId,
      executed_at: remote.executedAt,
    },
    idempotency_key: row.idempotency_key,
  };
}
