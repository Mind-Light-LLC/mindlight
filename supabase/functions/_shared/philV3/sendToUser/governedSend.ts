/**
 * One send path for Phil (Edge / Deno): every message to a person, on every
 * door, passes through one governed record with the same check.
 *
 *   governedSend      A door that can wait (a notice by iMessage, SMS or email).
 *                     Runs the verdict into a governed_actions row FIRST, sends
 *                     only an approved, due row, then settles it. No row, no
 *                     send. A row already executed is never sent twice.
 *   recordInlineSend  A door a person is waiting on (web chat, a reply to the
 *                     text they just sent, a result posted to their thread).
 *                     The words already went out on the live response; routing
 *                     them through a queue would add latency to every turn, so
 *                     the row is written after, as approved then executed. It
 *                     never throws and never delays the reply.
 *   sweepUnsettledPhilSends  The outbox dispatcher's pass: an approved row
 *                     still unsettled long after it was due means its sender
 *                     stopped mid-send. It is closed as failed so nothing reads
 *                     approved forever. A deferred row is not touched before
 *                     its not_before.
 *
 * With the outbox off (store null) every door behaves exactly as before.
 * No `any`, no em dashes.
 */

import { stableHashJson } from '../../auditLogWrite.ts';
import {
  buildPhilSendReceipt,
  buildPhilSendRow,
  digestContent,
  type PhilSendRequest,
  type SendDecision,
} from './outbox.ts';
import { createPhilSendOutboxFromEnv, type PhilSendOutboxStore } from './outboxStore.ts';

export interface TransportResult {
  ok: boolean;
  remoteId?: string | null;
  /** Why it did not go. */
  reason?: string;
  /** True when it did not go for a reason that is not a fault (unregistered, no address). */
  skipped?: boolean;
}

export type GovernedSendOutcome =
  | { kind: 'sent'; actionId: string | null; remoteId: string | null }
  | { kind: 'already_sent'; actionId: string }
  | { kind: 'held'; actionId: string | null; notBefore: string }
  | { kind: 'refused'; actionId: string | null; reason: string }
  | { kind: 'not_sent'; actionId: string | null; reason: string; skipped: boolean }
  | { kind: 'closed'; actionId: string; status: string };

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function executedSettlement(
  row: ReturnType<typeof buildPhilSendRow>,
  remoteId: string | null,
  executedAt: string,
) {
  const receipt = buildPhilSendReceipt(row, { referenceId: remoteId, executedAt });
  return {
    status: 'executed' as const,
    executedAt,
    remoteReferenceId: remoteId,
    receiptHash: await stableHashJson(receipt),
    remoteAcknowledgement: { delivered_by: row.execution_rail, at: executedAt },
  };
}

export async function governedSend(args: {
  store: PhilSendOutboxStore | null;
  request: PhilSendRequest;
  decision: SendDecision;
  now: Date;
  transport: () => Promise<TransportResult>;
}): Promise<GovernedSendOutcome> {
  const { store, request, decision, now, transport } = args;
  if (!store) {
    if (decision.verdict === 'refuse')
      return { kind: 'refused', actionId: null, reason: decision.reason };
    if (decision.verdict === 'defer')
      return { kind: 'held', actionId: null, notBefore: decision.notBefore };
    const res = await transport();
    return res.ok
      ? { kind: 'sent', actionId: null, remoteId: res.remoteId ?? null }
      : {
          kind: 'not_sent',
          actionId: null,
          reason: res.reason ?? 'send_failed',
          skipped: res.skipped === true,
        };
  }

  const row = buildPhilSendRow(request, decision, await digestContent(request.content));
  const stored = await store.open(row);
  if (stored.status === 'executed') return { kind: 'already_sent', actionId: stored.id };
  if (stored.status === 'policy_blocked') {
    return {
      kind: 'refused',
      actionId: stored.id,
      reason: decision.verdict === 'refuse' ? decision.reason : 'held',
    };
  }
  if (stored.status !== 'approved')
    return { kind: 'closed', actionId: stored.id, status: stored.status };

  // An approved row from an earlier deferral: the check runs again now, and a
  // refusal today cancels it rather than sending on yesterday's consent.
  if (decision.verdict === 'refuse') {
    await store.settle(stored.id, { status: 'cancelled', reason: decision.reason });
    return { kind: 'refused', actionId: stored.id, reason: decision.reason };
  }
  const due = stored.notBefore ?? (decision.verdict === 'defer' ? decision.notBefore : null);
  if (due && Date.parse(due) > now.getTime())
    return { kind: 'held', actionId: stored.id, notBefore: due };

  let res: TransportResult;
  try {
    res = await transport();
  } catch (e) {
    res = { ok: false, reason: errText(e) };
  }
  if (!res.ok) {
    const reason = res.reason ?? 'send_failed';
    await store.settle(stored.id, { status: res.skipped ? 'cancelled' : 'failed', reason });
    return { kind: 'not_sent', actionId: stored.id, reason, skipped: res.skipped === true };
  }
  const remoteId = res.remoteId ?? null;
  await store.settle(stored.id, await executedSettlement(row, remoteId, new Date().toISOString()));
  return { kind: 'sent', actionId: stored.id, remoteId };
}

/** Record a send that already went out on a live response. Never throws. */
export async function recordInlineSend(args: {
  store: PhilSendOutboxStore | null;
  request: PhilSendRequest;
  decision?: SendDecision;
  remoteId?: string | null;
  executedAt?: Date;
}): Promise<string | null> {
  if (!args.store || !args.request.content.trim()) return null;
  try {
    const decision = args.decision ?? { verdict: 'send' };
    const row = buildPhilSendRow(args.request, decision, await digestContent(args.request.content));
    const stored = await args.store.open(row);
    if (stored.status === 'approved') {
      const at = (args.executedAt ?? new Date()).toISOString();
      await args.store.settle(stored.id, await executedSettlement(row, args.remoteId ?? null, at));
    }
    return stored.id;
  } catch (e) {
    console.warn('[sendToUser.outbox] inline send not recorded:', errText(e));
    return null;
  }
}

const inflight = new Set<Promise<unknown>>();

/** Run `work` after the response without delaying it (Edge waitUntil when present). */
export function afterResponse(work: Promise<unknown>): void {
  const edge = (
    globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }
  ).EdgeRuntime;
  const safe: Promise<unknown> = work.catch(() => undefined).finally(() => inflight.delete(safe));
  inflight.add(safe);
  if (typeof edge?.waitUntil === 'function') edge.waitUntil(safe);
}

/** Resolves once every record started by `afterResponse` has finished (tests, shutdown). */
export async function awaitSendRecords(): Promise<void> {
  while (inflight.size > 0) await Promise.all([...inflight]);
}

/** How long past due an approved send may stay unsettled before the sweep closes it. */
export const UNSETTLED_GRACE_MS = 30 * 60 * 1000;

export interface PhilSendSweepSummary {
  checked: number;
  closed: number;
}

export async function sweepUnsettledPhilSends(
  store: PhilSendOutboxStore,
  now: Date,
  limit = 100,
): Promise<PhilSendSweepSummary> {
  const cutoff = now.getTime() - UNSETTLED_GRACE_MS;
  const rows = await store.listApproved(new Date(cutoff).toISOString(), limit);
  let closed = 0;
  for (const row of rows) {
    if (row.notBefore && Date.parse(row.notBefore) > cutoff) continue;
    const ok = await store.settle(row.id, {
      status: 'failed',
      reason: 'unsettled: the sender stopped before reporting',
    });
    if (ok) closed += 1;
  }
  return { checked: rows.length, closed };
}

/** A governed send as a notice delivery entry records it. */
export interface DeliveryStatus {
  status: 'sent' | 'skipped' | 'failed' | 'deferred';
  reason?: string;
}

/**
 * `governedSend` for a door that keeps its own delivery ledger. A store that
 * cannot be written is a refusal to send (`outbox_unavailable`), never a send
 * without its record.
 */
export async function governedDelivery(
  args: Parameters<typeof governedSend>[0],
): Promise<DeliveryStatus> {
  let out: GovernedSendOutcome;
  try {
    out = await governedSend(args);
  } catch (e) {
    console.warn('[sendToUser.outbox] send not opened:', errText(e));
    return { status: 'failed', reason: 'outbox_unavailable' };
  }
  switch (out.kind) {
    case 'sent':
    case 'already_sent':
      return { status: 'sent' };
    case 'held':
      return { status: 'deferred', reason: 'quiet_hours' };
    case 'refused':
      return { status: 'skipped', reason: out.reason };
    case 'not_sent':
      return { status: out.skipped ? 'skipped' : 'failed', reason: out.reason };
    default:
      return { status: 'failed', reason: `already_${out.status}` };
  }
}

/** The live text-channel turn, as much of it as the record needs. */
export interface ChannelReplyScope {
  nonprofitId: string;
  userId: string;
  channel: string;
  correlationId: string;
}

const REPLY_CHANNELS: ReadonlySet<string> = new Set(['imessage', 'sms', 'whatsapp']);

/**
 * Record a reply to a text the person just sent, then hand the result back
 * unchanged. The reply is the webhook's response (Twilio TwiML, or the iMessage
 * gateway's send), so it stays direct; the record is written off the response
 * path. The check still runs: a reply carries no consent refusal and is never
 * held, so it records `send`.
 */
export function recordChannelReply<T extends { parts: string[] }>(
  scope: ChannelReplyScope,
  result: T,
  store: PhilSendOutboxStore | null = createPhilSendOutboxFromEnv(),
): T {
  if (!REPLY_CHANNELS.has(scope.channel)) return result;
  afterResponse(
    recordInlineSend({
      store,
      request: {
        door: 'channel_reply',
        channel: scope.channel as 'imessage' | 'sms' | 'whatsapp',
        nonprofitId: scope.nonprofitId,
        recipientUserId: scope.userId,
        idempotencyKey: `reply:${scope.channel}:${scope.correlationId}`,
        content: result.parts.join('\n'),
        sourceRecordId: scope.correlationId,
      },
    }),
  );
  return result;
}
