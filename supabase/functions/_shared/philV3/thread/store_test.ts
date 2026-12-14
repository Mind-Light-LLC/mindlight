/**
 * The thread store: owner filtering, idempotent append, tail order, refusals.
 * An in-memory rows client stands in for Postgres, including the trigger's
 * gapless seq and the (thread_id, idempotency_key) do-nothing. No `any`.
 */

import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { createThreadStore } from './store.ts';
import { threadToHistory, turnMessageKey } from './history.ts';
import type { RowsResult, ThreadOwner, ThreadRowsClient, ThreadStore } from './types.ts';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const ME: ThreadOwner = { userId: 'user-a', nonprofitId: 'org-1' };
const OTHER_ORG: ThreadOwner = { userId: 'user-a', nonprofitId: 'org-2' };
const OTHER_USER: ThreadOwner = { userId: 'user-b', nonprofitId: 'org-1' };

type Session = {
  id: string;
  user_id: string;
  nonprofit_id: string;
  state: string;
  last_activity_at: string;
};

const SESSIONS: Session[] = [
  {
    id: T1,
    user_id: 'user-a',
    nonprofit_id: 'org-1',
    state: 'active',
    last_activity_at: '2026-10-17T10:00:00Z',
  },
  {
    id: T2,
    user_id: 'user-a',
    nonprofit_id: 'org-1',
    state: 'active',
    last_activity_at: '2026-10-19T09:00:00Z',
  },
];

function owns(s: Session, owner: ThreadOwner): boolean {
  return s.user_id === owner.userId && s.nonprofit_id === owner.nonprofitId;
}

function fakeRows(sessions: Session[], failWith: string | null = null) {
  const messages: Record<string, unknown>[] = [];
  const counters = new Map<string, number>();
  const calls: string[] = [];
  const done = (rows: Record<string, unknown>[]): Promise<RowsResult> =>
    Promise.resolve(failWith ? { rows: [], error: failWith } : { rows, error: null });
  const client: ThreadRowsClient = {
    selectOwnedThread(owner, threadId) {
      calls.push('owned');
      return done(sessions.filter((s) => s.id === threadId && owns(s, owner)));
    },
    selectLatestThread(owner) {
      calls.push('latest');
      const rows = sessions
        .filter((s) => owns(s, owner) && s.state === 'active')
        .sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at));
      return done(rows.slice(0, 1));
    },
    insertMessage(row) {
      calls.push('insert');
      if (failWith) return done([]);
      const threadId = String(row.thread_id);
      const dup = messages.some(
        (m) => m.thread_id === threadId && m.idempotency_key === row.idempotency_key,
      );
      if (dup) return done([]);
      const seq = (counters.get(threadId) ?? 0) + 1;
      counters.set(threadId, seq);
      const nonprofitId = sessions.find((s) => s.id === threadId)?.nonprofit_id;
      const id = `m${messages.length + 1}`;
      messages.push({ ...row, id, seq, nonprofit_id: nonprofitId, created_at: 'x', sent: row });
      return done([{ id, seq }]);
    },
    selectTail(owner, threadId, limit) {
      calls.push('tail');
      const rows = messages
        .filter((m) => m.thread_id === threadId && m.nonprofit_id === owner.nonprofitId)
        .sort((a, b) => Number(b.seq) - Number(a.seq))
        .slice(0, limit);
      return done(rows);
    },
  };
  return { client, messages, calls };
}

function append(
  store: ThreadStore,
  key: string,
  content: string,
  role: 'user' | 'assistant' = 'user',
) {
  return store.appendMessage(ME, {
    threadId: T1,
    role,
    channel: 'web',
    content,
    idempotencyKey: key,
    authorUserId: 'user-a',
  });
}

Deno.test('thread store | person thread is the most recently active one, any port', async () => {
  const store = createThreadStore(fakeRows(SESSIONS).client);
  assertEquals((await store.resolvePersonThread(ME))?.id, T2);
  assertEquals(await store.resolvePersonThread(OTHER_ORG), null);
  assertEquals(await store.resolvePersonThread(OTHER_USER), null);
});

Deno.test('thread store | append numbers messages and a retried key writes nothing', async () => {
  const { client, messages } = fakeRows(SESSIONS);
  const store = createThreadStore(client);
  assertEquals(await append(store, 'turn:c1:user', 'How much is left on the HDSA grant?'), {
    written: true,
    seq: 1,
  });
  assertEquals(await append(store, 'turn:c1:assistant', 'About $12,400.', 'assistant'), {
    written: true,
    seq: 2,
  });
  assertEquals(await append(store, 'turn:c1:user', 'How much is left on the HDSA grant?'), {
    written: false,
    seq: null,
  });
  assertEquals(messages.length, 2);
  // Phil's own message never carries an author, whatever the caller passed.
  assertEquals(messages[0].author_user_id, 'user-a');
  assertEquals(messages[1].author_user_id, null);
  // The row sent never names its own seq or org; the trigger owns both.
  const sent = messages[0].sent as Record<string, unknown>;
  assert(!('seq' in sent) && !('nonprofit_id' in sent));
});

Deno.test('thread store | refuses a thread that is not this person in this workspace', async () => {
  const { client, calls } = fakeRows(SESSIONS);
  const store = createThreadStore(client);
  for (const owner of [OTHER_ORG, OTHER_USER]) {
    await assertRejects(
      () =>
        store.appendMessage(owner, {
          threadId: T1,
          role: 'user',
          channel: 'sms',
          content: 'hi',
          idempotencyKey: 'k',
        }),
      Error,
      'not this person',
    );
    assertEquals(await store.readTail(owner, T1, 10), []);
  }
  assert(!calls.includes('insert'));
  assert(!calls.includes('tail'));
});

Deno.test('thread store | rejects malformed input before any query', async () => {
  const { client, calls } = fakeRows(SESSIONS);
  const store = createThreadStore(client);
  const base = {
    threadId: T1,
    role: 'user' as const,
    channel: 'web',
    content: 'x',
    idempotencyKey: 'k',
  };
  await assertRejects(
    () => store.appendMessage(ME, { ...base, threadId: 'not-a-uuid' }),
    Error,
    'uuid',
  );
  await assertRejects(
    () => store.appendMessage(ME, { ...base, channel: 'Web Chat' }),
    Error,
    'snake',
  );
  await assertRejects(
    () => store.appendMessage(ME, { ...base, idempotencyKey: '' }),
    Error,
    'idempotency',
  );
  await assertRejects(
    () => store.appendMessage(ME, { ...base, idempotencyKey: 'k'.repeat(201) }),
    Error,
    'idempotency',
  );
  await assertRejects(() => store.appendMessage(ME, { ...base, content: '   ' }), Error, 'empty');
  await assertRejects(
    () => store.resolvePersonThread({ userId: '', nonprofitId: 'org-1' }),
    Error,
    'owner',
  );
  assertEquals(calls, []);
});

Deno.test('thread store | tail is bounded and returned oldest first', async () => {
  const { client } = fakeRows(SESSIONS);
  const store = createThreadStore(client);
  for (let i = 1; i <= 5; i += 1) await append(store, `k${i}`, `message ${i}`);
  const tail = await store.readTail(ME, T1, 3);
  assertEquals(
    tail.map((m) => m.seq),
    [3, 4, 5],
  );
  assertEquals(
    tail.map((m) => m.content),
    ['message 3', 'message 4', 'message 5'],
  );
  assertEquals(await store.readTail(ME, T1, 0), []);
});

Deno.test('thread store | a database error surfaces, never read as an empty thread', async () => {
  const store = createThreadStore(fakeRows(SESSIONS, 'connection reset').client);
  await assertRejects(() => store.resolvePersonThread(ME), Error, 'connection reset');
  await assertRejects(() => store.readTail(ME, T1, 5), Error, 'connection reset');
});

Deno.test('thread history | user and assistant only, clipped, newest kept, oldest first', () => {
  const msg = (seq: number, role: 'user' | 'assistant' | 'system', content: string) => ({
    id: `m${seq}`,
    threadId: T1,
    seq,
    role,
    channel: 'web',
    content,
    turnId: null,
    authorUserId: null,
    createdAt: '',
  });
  const history = threadToHistory(
    [
      msg(3, 'assistant', 'b'),
      msg(1, 'user', 'a'),
      msg(2, 'system', 'internal'),
      msg(4, 'user', '  '),
      msg(5, 'user', 'x'.repeat(2500)),
    ],
    2,
  );
  assertEquals(
    history.map((h) => h.role),
    ['assistant', 'user'],
  );
  assertEquals(history[1].text.length, 2000);
  assertEquals(turnMessageKey('abc', 'user'), 'turn:abc:user');
});
