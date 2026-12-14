/**
 * send_to_user's inbox step: put a message on the person's thread (Edge / Deno).
 *
 * The thread IS the inbox (types.ts). Until 2026-10-19 nothing wrote there, so
 * a background run's result lived in `task_runs` and a notice row, and the next
 * time the person asked Phil about it, on the web or by text, Phil had no idea
 * the run had happened. This step writes the result into the same record every
 * port reads its history from, as one assistant message, so the next turn on
 * any port sees it.
 *
 * Text and email stay with `phil_notify`, which already decides those doors
 * with consent, quiet hours and the daily cap (`planDelivery`). This file adds
 * no external delivery.
 *
 * Idempotent on the caller's key (a retried job writes nothing twice). A person
 * with no open thread yet gets none: the run is still in their inbox notices and
 * `task_runs`, and the first turn they start will not carry it. Never throws.
 * No `any`, no em dashes.
 */

import type { ThreadOwner, ThreadStore } from '../thread/mod.ts';
import { recordInlineSend } from './governedSend.ts';
import type { PhilSendOutboxStore } from './outboxStore.ts';
import type { SendToUserMessage } from './types.ts';

export type ThreadDeliveryOutcome = 'written' | 'duplicate' | 'no_thread' | 'empty' | 'failed';

export interface ThreadDeliveryReceipt {
  outcome: ThreadDeliveryOutcome;
  threadId: string | null;
  seq: number | null;
}

/** The line a message adds when it waits for the person. Approvals stay in the app. */
function expectationLine(message: SendToUserMessage): string | null {
  switch (message.expects) {
    case 'approval':
      return 'This is waiting for your approval in your workspace. Nothing happens until you approve it there.';
    case 'choice':
      return message.choices && message.choices.length > 0
        ? `Tell me which you prefer: ${message.choices.join(', ')}.`
        : null;
    case 'secure_input':
      return `Open your workspace to enter ${message.secureInput?.label ?? 'it'} securely. Never send it by text.`;
    default:
      return null;
  }
}

/** The message as the thread stores it: Phil's words, then what it waits for. */
export function threadContentFor(message: SendToUserMessage): string {
  const ask = expectationLine(message);
  return [message.text.trim(), ask].filter((part) => part && part.length > 0).join('\n\n');
}

export async function deliverToThread(args: {
  store: ThreadStore;
  owner: ThreadOwner;
  message: SendToUserMessage;
  /** Unique per delivery, e.g. `job:<jobId>:result`. */
  idempotencyKey: string;
  /** The port the message left by. `job` for a background run. */
  channel?: string;
  /**
   * The governed send record. When present, a message newly written to the
   * thread is recorded as one `phil.send_to_user` row on the inbox door. A
   * duplicate write records nothing new (the key is the same).
   */
  outbox?: PhilSendOutboxStore | null;
}): Promise<ThreadDeliveryReceipt> {
  const content = threadContentFor(args.message);
  if (!content) return { outcome: 'empty', threadId: null, seq: null };
  try {
    const thread = await args.store.resolvePersonThread(args.owner);
    if (!thread) return { outcome: 'no_thread', threadId: null, seq: null };
    const appended = await args.store.appendMessage(args.owner, {
      threadId: thread.id,
      role: 'assistant',
      channel: args.channel ?? 'job',
      content,
      idempotencyKey: args.idempotencyKey,
    });
    if (appended.written && args.outbox) {
      await recordInlineSend({
        store: args.outbox,
        request: {
          door: 'thread_post',
          channel: 'inbox',
          nonprofitId: args.owner.nonprofitId,
          recipientUserId: args.owner.userId,
          idempotencyKey: `thread:${args.idempotencyKey}`,
          content,
          expects: args.message.expects,
          sourceRecordId: thread.id,
          workItemId: args.message.workItemId,
        },
      });
    }
    return {
      outcome: appended.written ? 'written' : 'duplicate',
      threadId: thread.id,
      seq: appended.seq,
    };
  } catch (caught: unknown) {
    console.warn('[sendToUser.threadDelivery] not written:', (caught as Error).message);
    return { outcome: 'failed', threadId: null, seq: null };
  }
}
