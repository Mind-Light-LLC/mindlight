/**
 * Phil's one conversation record: types (Edge / Deno runtime).
 *
 * A thread is a `phil_sessions` row and its messages are `phil_thread_messages`
 * rows (20261014003150_phil_thread_seq.sql). One person keeps one record per
 * task, and every port (web, text, email, a background run) reads and writes
 * that same record. A port never keeps a history of its own.
 *
 * Domain fact, not a model fact: what a person said and what Phil answered is
 * the org's record whatever model reads it. No `any`, no em dashes.
 */

/** Who may write to a thread. Tables allow these and nothing else. */
export const THREAD_ROLES = ['user', 'assistant', 'system'] as const;
export type ThreadRole = (typeof THREAD_ROLES)[number];

/** Same shape as the `phil_thread_messages_channel_shape` check. */
export const THREAD_CHANNEL_SHAPE = /^[a-z][a-z0-9_]{0,31}$/;

/** The proven actor and workspace. Every read and write is filtered by both. */
export interface ThreadOwner {
  userId: string;
  nonprofitId: string;
}

/** One message as the store returns it. Oldest first wherever a list is returned. */
export interface ThreadMessage {
  id: string;
  threadId: string;
  seq: number;
  role: ThreadRole;
  channel: string;
  content: string;
  turnId: string | null;
  authorUserId: string | null;
  createdAt: string;
}

export interface AppendMessageInput {
  threadId: string;
  role: ThreadRole;
  /** The port the message arrived on or left by (`web`, `sms`, `job`). */
  channel: string;
  content: string;
  /** Unique per thread. A retry with the same key writes nothing. */
  idempotencyKey: string;
  turnId?: string | null;
  /** The person who wrote a `user` message. Never set for Phil's own messages. */
  authorUserId?: string | null;
}

export interface AppendResult {
  /** False when the key was already in the thread and nothing was written. */
  written: boolean;
  /** The new row's seq, when one was written. */
  seq: number | null;
}

/** The thread a person's next turn continues, as `phil_sessions` records it. */
export interface PersonThread {
  id: string;
  lastActivityAt: string;
}

/** Raw rows in, raw rows out. Injected so tests need no database. */
export interface ThreadRowsClient {
  /** The owner's thread row, or none when it is not theirs in this workspace. */
  selectOwnedThread(owner: ThreadOwner, threadId: string): Promise<RowsResult>;
  /** The owner's most recently active open thread in this workspace. */
  selectLatestThread(owner: ThreadOwner): Promise<RowsResult>;
  /** Insert one message; a duplicate idempotency key inserts nothing and returns no row. */
  insertMessage(row: Record<string, unknown>): Promise<RowsResult>;
  /** The newest `limit` live messages of a thread, NEWEST FIRST. */
  selectTail(owner: ThreadOwner, threadId: string, limit: number): Promise<RowsResult>;
}

export interface RowsResult {
  rows: Record<string, unknown>[];
  error: string | null;
}

export interface ThreadStore {
  /** The thread the person's next turn continues, whichever port it arrives on. */
  resolvePersonThread(owner: ThreadOwner): Promise<PersonThread | null>;
  /** True when `threadId` is the owner's thread in this workspace. */
  ownsThread(owner: ThreadOwner, threadId: string): Promise<boolean>;
  appendMessage(owner: ThreadOwner, input: AppendMessageInput): Promise<AppendResult>;
  /** The newest `limit` messages, returned OLDEST FIRST. */
  readTail(owner: ThreadOwner, threadId: string, limit: number): Promise<ThreadMessage[]>;
}
