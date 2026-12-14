import { describe, expect, it } from 'vitest';
import type { NonprofitMemberTaskRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import type { HomePageReads, HomeRead } from './data/HomePageDataProvider';
import { homePageFixture } from './data/homePageFixture';
import type { HomeDatedItem } from './data/homeWeek';
import { buildHomePhilSentence, type HomeSentencePart } from './homePhilSentence';

const LOADING: HomeRead = { state: 'loading', error: null };
const FAILED: HomeRead = { state: 'failed', error: 'down' };

interface Shape {
  drafts?: number;
  tasks?: number;
  days?: string[];
  reads?: Partial<HomePageReads>;
}

function sentence({ drafts = 0, tasks = 0, days = [], reads = {} }: Shape = {}) {
  const base = homePageFixture({}, new Date(2026, 10, 10, 12));
  const ids = (count: number, prefix: string) =>
    Array.from({ length: count }, (_, i) => `${prefix}${i}`);
  const approvals = ids(drafts, 'd').map(
    (id) => ({ id, title: id, canDecide: true }) as AgentTaskRecord,
  );
  const myTasks = ids(tasks, 't').map((id) => ({ id, status: 'open' }) as NonprofitMemberTaskRow);
  const items = days.map((day, i): HomeDatedItem => ({
    id: `bill:${i}`,
    kind: 'bill',
    title: 'Rent',
    day,
    amount: null,
  }));
  const week = { ...base.week, items };
  return buildHomePhilSentence({
    ledger: { ...base.ledger, approvals },
    myTasks,
    week,
    reads: { ...base.reads, ...reads },
  });
}

const say = (parts: HomeSentencePart[] | null): string | null =>
  parts ? parts.map((part) => part.text).join('') : null;

describe('buildHomePhilSentence', () => {
  it('says what waits on you and what is due this week, with the numbers strong', () => {
    const days = ['2026-11-12', '2026-11-13', '2026-11-16'];
    const parts = sentence({ drafts: 2, tasks: 1, days });
    expect(say(parts)).toBe(
      'You have 2 Phil drafts to decide and 1 task from a teammate. 3 things are due this week, the first in 2 days.',
    );
    const strong = parts?.filter((part) => part.strong).map((part) => part.text);
    expect(strong).toEqual(['2 Phil drafts', '1 task', '3 things', 'in 2 days']);
  });

  it('words each count plainly, zero included', () => {
    expect(say(sentence({ drafts: 1 }))).toBe(
      'You have 1 Phil draft to decide. Nothing is due this week.',
    );
    expect(say(sentence({ tasks: 3, days: ['2026-11-10'] }))).toBe(
      'You have 3 tasks from teammates. One thing is due this week, today.',
    );
    expect(say(sentence({ days: ['2026-11-11', '2026-11-11'] }))).toBe(
      'Nothing is waiting on you. 2 things are due this week, the first tomorrow.',
    );
  });

  it('names a failed read instead of counting around it', () => {
    expect(
      say(sentence({ tasks: 2, days: ['2026-11-12'], reads: { ledger: FAILED, bills: FAILED } })),
    ).toBe(
      "I could not check what is waiting on you just now. I could not read all of this week's dates.",
    );
  });

  it('leaves out what is still loading, and stays quiet until something loads', () => {
    expect(say(sentence({ drafts: 1, reads: { events: LOADING } }))).toBe(
      'You have 1 Phil draft to decide.',
    );
    expect(say(sentence({ reads: { ledger: LOADING } }))).toBe('Nothing is due this week.');
    expect(sentence({ reads: { ledger: LOADING, myTasks: LOADING } })).toBeNull();
  });
});
