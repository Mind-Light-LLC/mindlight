/**
 * The promise check: any open promise refuses completion. No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import type { PhilPromise, PromiseStatus } from '../../philPromises/types.ts';
import { checkRunPromises } from './promises.ts';

const NOW = new Date('2026-10-13T20:00:00Z');

function promise(id: string, status: PromiseStatus, dueAt: string | null = null): PhilPromise {
  return {
    id,
    nonprofitId: 'org-1',
    userId: 'user-1',
    threadId: 't1',
    statement: `promise ${id}`,
    kind: 'deliverable',
    dueAt,
    status,
    ownerJobId: null,
    keptAt: null,
    sourceTurnId: null,
    createdAt: '2026-10-13T00:00:00Z',
  };
}

Deno.test('promises | no promises, or all settled, may complete', () => {
  assertEquals(checkRunPromises([], NOW).canComplete, true);
  const settled = checkRunPromises(
    [promise('a', 'kept'), promise('b', 'broken'), promise('c', 'cancelled')],
    NOW,
  );
  assertEquals(settled.canComplete, true);
  assertEquals(settled.settled.length, 3);
  assertEquals(settled.reason, null);
});

Deno.test('promises | an open promise refuses completion and is named', () => {
  const check = checkRunPromises([promise('a', 'kept'), promise('b', 'open')], NOW);
  assertEquals(check.canComplete, false);
  assertEquals(
    check.open.map((p) => p.id),
    ['b'],
  );
  assert(check.reason?.startsWith('1 promise is still open'));
});

Deno.test('promises | overdue is only a readable due time in the past', () => {
  const check = checkRunPromises(
    [
      promise('late', 'open', '2026-10-12T00:00:00Z'),
      promise('later', 'open', '2026-10-20T00:00:00Z'),
      promise('unreadable', 'open', 'next friday'),
      promise('undated', 'open'),
    ],
    NOW,
  );
  assertEquals(
    check.overdue.map((p) => p.id),
    ['late'],
  );
  assertEquals(check.open.length, 4);
  assert(check.reason?.includes('4 promises are still open, 1 past due'));
});

Deno.test('promises | a duplicated row counts once', () => {
  const check = checkRunPromises([promise('a', 'open'), promise('a', 'open')], NOW);
  assertEquals(check.open.length, 1);
});
