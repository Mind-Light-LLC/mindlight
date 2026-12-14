/**
 * Phil's one conversation record, read and written by every port. A port turns
 * inbound into a message on the person's thread, shapes the reply for its
 * channel, and records delivery; it never keeps its own history. No `any`, no
 * em dashes.
 */

export type {
  AppendMessageInput,
  AppendResult,
  PersonThread,
  RowsResult,
  ThreadMessage,
  ThreadOwner,
  ThreadRole,
  ThreadRowsClient,
  ThreadStore,
} from './types.ts';
export { THREAD_CHANNEL_SHAPE, THREAD_ROLES } from './types.ts';
export {
  createThreadStore,
  IDEMPOTENCY_KEY_MAX,
  isThreadId,
  TAIL_READ_CAP,
  toThreadMessage,
} from './store.ts';
export { supabaseThreadRows, THREAD_MESSAGE_COLUMNS } from './supabaseRows.ts';
export {
  THREAD_HISTORY_MESSAGE_MAX_CHARS,
  THREAD_HISTORY_MESSAGES,
  threadToHistory,
  turnMessageKey,
} from './history.ts';
