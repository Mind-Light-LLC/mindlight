/**
 * The inbox step: a background run's result lands on the person's thread, once,
 * as Phil's own message, and the next turn on any port reads it. An approval is
 * pointed at the app, never asked for by reply. No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  createThreadStore,
  type RowsResult,
  type ThreadOwner,
  type ThreadRowsClient,
  threadToHistory,
} from '../thread/mod.ts';
import { deliverToThread, threadContentFor } from './threadDelivery.ts';
import type { SendToUserMessage } from './types.ts';

const THREAD = '44444444-4444-4444-8444-444444444444';
const OWNER: ThreadOwner = { userId: 'user-a', nonprofitId: 'mind-light-test-nonprofit' };

function memory(opts: { thread?: boolean; fail?: boolean } = {}) {
  const messages: Record<string, unknown>[] = [];
  const done = (rows: Record<string, unknown>[]): Promise<RowsResult> =>
    Promise.resolve(opts.fail ? { rows: [], error: 'down' } : { rows, error: null });
  const rows: ThreadRowsClient = {
    selectOwnedThread: (_o, id) => done(id === THREAD ? [{ id }] : []),
    selectLatestThread: () =>
      done(opts.thread === false ? [] : [{ id: THREAD, last_activity_at: '2026-10-19T09:00:00Z' }]),
    insertMessage(row) {
      if (messages.some((m) => m.idempotency_key === row.idempotency_key)) return done([]);
      messages.push({ ...row, id: `m${messages.length + 1}`, seq: messages.length + 1 });
      return done([{ id: `m${messages.length}`, seq: messages.length }]);
    },
    selectTail: () => done([...messages].reverse()),
  };
  return { store: createThreadStore(rows), messages };
}

function msg(over: Partial<SendToUserMessage> = {}): SendToUserMessage {
  return {
    text: 'Your **weekly grant digest** is ready: 3 deadlines in the next 30 days.',
    blocks: [],
    channels: ['inbox'],
    expects: 'none',
    choices: null,
    workItemId: null,
    secureInput: null,
    endsTurn: false,
    ...over,
  };
}

Deno.test('thread delivery | a run result lands once and the next turn reads it', async () => {
  const { store, messages } = memory();
  const args = { store, owner: OWNER, message: msg(), idempotencyKey: 'run:r1:result' };
  const first = await deliverToThread(args);
  assertEquals(first, { outcome: 'written', threadId: THREAD, seq: 1 });
  assertEquals((await deliverToThread(args)).outcome, 'duplicate');
  assertEquals(messages.length, 1);
  assertEquals(messages[0].role, 'assistant');
  assertEquals(messages[0].channel, 'job');
  assertEquals(messages[0].author_user_id, null);

  const tail = await store.readTail(OWNER, THREAD, 12);
  const history = threadToHistory(tail);
  assertEquals(history.length, 1);
  assert(history[0].text.includes('weekly grant digest'));
});

Deno.test('thread delivery | an approval points at the workspace, never asks for a reply', () => {
  const text = threadContentFor(msg({ expects: 'approval', workItemId: 'w1' }));
  assert(text.includes('approval in your workspace'));
  assert(!/reply|text back|yes/i.test(text));
});

Deno.test(
  'thread delivery | no open thread, an empty message, or a fault writes nothing',
  async () => {
    const none = memory({ thread: false });
    const noThread = await deliverToThread({
      store: none.store,
      owner: OWNER,
      message: msg(),
      idempotencyKey: 'k',
    });
    assertEquals(noThread.outcome, 'no_thread');
    const empty = memory();
    const blank = await deliverToThread({
      store: empty.store,
      owner: OWNER,
      message: msg({ text: '   ' }),
      idempotencyKey: 'k',
    });
    assertEquals(blank.outcome, 'empty');
    const broken = memory({ fail: true });
    const failed = await deliverToThread({
      store: broken.store,
      owner: OWNER,
      message: msg(),
      idempotencyKey: 'k',
    });
    assertEquals(failed.outcome, 'failed');
    assertEquals(none.messages.length + empty.messages.length + broken.messages.length, 0);
  },
);
