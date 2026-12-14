/**
 * Phil thread store over an injected rows client (Edge / Deno runtime).
 *
 * WHO WRITES. Only the service role may insert into `phil_thread_messages`
 * (20261014003150_phil_thread_seq.sql grants authenticated SELECT and nothing
 * else), the same posture as the promise ledger. So the store runs on the Edge
 * service-role client, and it is only ever handed an owner the caller already
 * PROVED: web ingress proves a JWT and a seat, text ingress proves a verified
 * phone and a seat. Every read and write here is ALSO filtered by that proven
 * user and workspace, and a write to a thread the owner does not hold is refused
 * before the insert, so the service role never widens what a person reaches.
 *
 * SEQ AND ORG ARE NOT OURS. The insert trigger assigns `seq` under the counter
 * lock and stamps `nonprofit_id` from the thread, overwriting anything sent, so
 * the row carries neither.
 *
 * No `any`, no em dashes.
 */

import {
  type AppendMessageInput,
  type AppendResult,
  type PersonThread,
  THREAD_CHANNEL_SHAPE,
  THREAD_ROLES,
  type ThreadMessage,
  type ThreadOwner,
  type ThreadRole,
  type ThreadRowsClient,
  type ThreadStore,
} from './types.ts';

/** `phil_thread_messages_idempotency_key_length`. */
export const IDEMPOTENCY_KEY_MAX = 200;

/** Hard ceiling on one tail read, whatever a caller asks for. */
export const TAIL_READ_CAP = 200;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isThreadId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function roleOf(value: unknown): ThreadRole | null {
  return THREAD_ROLES.find((r) => r === value) ?? null;
}

function seqOf(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/** Map one raw row; null when it is not a well-formed message. */
export function toThreadMessage(raw: Record<string, unknown>): ThreadMessage | null {
  const id = str(raw.id);
  const threadId = str(raw.thread_id);
  const role = roleOf(raw.role);
  const seq = seqOf(raw.seq);
  const content = typeof raw.content === 'string' ? raw.content : null;
  if (!id || !threadId || !role || content === null || seq === null) return null;
  return {
    id,
    threadId,
    seq,
    role,
    channel: str(raw.channel) ?? 'web',
    content,
    turnId: str(raw.turn_id),
    authorUserId: str(raw.author_user_id),
    createdAt: str(raw.created_at) ?? '',
  };
}

function assertOwner(owner: ThreadOwner): void {
  if (!owner.userId || !owner.nonprofitId) {
    throw new Error('thread owner needs a person and an org');
  }
}

function validate(input: AppendMessageInput): void {
  if (!isThreadId(input.threadId)) throw new Error('thread id must be a uuid');
  if (!roleOf(input.role)) throw new Error(`thread role "${String(input.role)}" is not allowed`);
  if (!THREAD_CHANNEL_SHAPE.test(input.channel)) {
    throw new Error(`thread channel "${input.channel}" is not snake case`);
  }
  const key = input.idempotencyKey;
  if (!key || key.length > IDEMPOTENCY_KEY_MAX) {
    throw new Error(`idempotency key must be 1 to ${IDEMPOTENCY_KEY_MAX} characters`);
  }
  if (input.content.trim().length === 0) throw new Error('thread message is empty');
}

export function createThreadStore(client: ThreadRowsClient): ThreadStore {
  async function ownsThread(owner: ThreadOwner, threadId: string): Promise<boolean> {
    assertOwner(owner);
    if (!isThreadId(threadId)) return false;
    const { rows, error } = await client.selectOwnedThread(owner, threadId);
    if (error) throw new Error(`phil_sessions read failed: ${error}`);
    return rows.some((row) => row.id === threadId);
  }

  return {
    async resolvePersonThread(owner) {
      assertOwner(owner);
      const { rows, error } = await client.selectLatestThread(owner);
      if (error) throw new Error(`phil_sessions read failed: ${error}`);
      const id = str(rows[0]?.id);
      const lastActivityAt = str(rows[0]?.last_activity_at);
      if (!id || !lastActivityAt || !isThreadId(id)) return null;
      const thread: PersonThread = { id, lastActivityAt };
      return thread;
    },

    ownsThread,

    async appendMessage(owner, input): Promise<AppendResult> {
      validate(input);
      if (!(await ownsThread(owner, input.threadId))) {
        throw new Error('thread is not this person in this workspace');
      }
      const { rows, error } = await client.insertMessage({
        thread_id: input.threadId,
        role: input.role,
        channel: input.channel,
        content: input.content,
        idempotency_key: input.idempotencyKey,
        turn_id: input.turnId ?? null,
        author_user_id: input.role === 'user' ? (input.authorUserId ?? null) : null,
      });
      if (error) throw new Error(`phil_thread_messages insert failed: ${error}`);
      if (rows.length === 0) return { written: false, seq: null };
      return { written: true, seq: seqOf(rows[0].seq) };
    },

    async readTail(owner, threadId, limit) {
      if (!isThreadId(threadId) || limit < 1) return [];
      if (!(await ownsThread(owner, threadId))) return [];
      const capped = Math.min(Math.floor(limit), TAIL_READ_CAP);
      const { rows, error } = await client.selectTail(owner, threadId, capped);
      if (error) throw new Error(`phil_thread_messages read failed: ${error}`);
      return rows
        .map(toThreadMessage)
        .filter((m): m is ThreadMessage => m !== null && m.threadId === threadId)
        .sort((a, b) => a.seq - b.seq);
    },
  };
}
