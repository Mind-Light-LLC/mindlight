import { describe, expect, it } from 'vitest';
import type { NonprofitMemberTaskRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import type { HomePageReads, HomeRead } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { waitingFace, waitingQueue, type WaitingFace } from './waitingFace';

const NOW = new Date('2026-11-10T12:00:00Z');
const NOTE = 'Work waiting inside each page, like gifts to code, is not counted here yet.';
const LOADING: HomeRead = { state: 'loading', error: null };
const FAILED: HomeRead = { state: 'failed', error: 'down' };

type Can = 'decide' | 'redraft' | 'none';
const draft = (id: string, workspaceTabId: string, createdAt: string, can: Can = 'decide') =>
  ({
    id,
    title: `Draft ${id}`,
    workspaceTabId,
    createdAt,
    canDecide: can === 'decide',
    canRedraft: can === 'redraft',
  }) as AgentTaskRecord;
const task = (id: string, status: string, created_at: string) =>
  ({ id, status, created_at, title: `Task ${id}` }) as NonprofitMemberTaskRow;

const DRAFTS = [
  draft('old', 'grants', '2026-11-03T10:00:00Z'),
  draft('dead', 'financials', '2026-11-09T09:00:00Z', 'redraft'),
];
const TASKS = [
  task('t1', 'open', '2026-11-08T09:00:00Z'),
  task('t2', 'in_progress', '2026-11-10T08:00:00Z'),
  task('t3', 'completed', '2026-11-01T08:00:00Z'),
];

function face(
  size: 'wide' | 'tall' | 'large',
  approvals: AgentTaskRecord[] = [],
  myTasks: NonprofitMemberTaskRow[] = [],
  reads: Partial<HomePageReads> = {},
): WaitingFace {
  const base = homePageFixture({}, NOW);
  const input = {
    ledger: { ...base.ledger, approvals },
    myTasks,
    reads: { ...base.reads, ...reads },
  };
  return waitingFace(input, size, NOW);
}

describe('waitingFace', () => {
  it('waits for both reads, and names the one that failed', () => {
    expect(face('large', [], [], { myTasks: LOADING })).toEqual({ state: 'loading' });
    const failures: Array<[Partial<HomePageReads>, string]> = [
      [{ ledger: FAILED, myTasks: LOADING }, 'the Phil drafts for you'],
      [{ myTasks: FAILED }, 'the tasks given to you'],
      [{ ledger: FAILED, myTasks: FAILED }, 'what is waiting on you'],
    ];
    for (const [reads, what] of failures) {
      expect(face('wide', [], [], reads)).toEqual({
        state: 'failed',
        sentence: `Could not load ${what}.`,
      });
    }
  });

  it('counts the drafts this viewer may act on and open tasks, ranked as Phil ranks them', () => {
    const large = face('large', DRAFTS, TASKS);
    expect(large).toMatchObject({
      figure: { value: 4, unit: 'things' },
      line: '2 Phil drafts to decide · 2 tasks from teammates',
      counts: { drafts: 2, tasks: 2 },
      needsPerson: true,
      oldest: 'Oldest has waited 7 days',
      hiddenCount: 1,
      notes: [NOTE],
      split: [
        { tab: null, count: 2 },
        { tab: 'financials', count: 1 },
        { tab: 'grants', count: 1 },
      ],
    });
    const rows = large.state === 'ready' ? large.rows : [];
    expect(rows.map((row) => [row.id, row.title, row.kind, row.tab, row.since])).toEqual([
      ['approval-dead', 'Draft dead', 'approval', 'financials', '2026-11-09T09:00:00Z'],
      ['approval-old', 'Draft old', 'approval', 'grants', '2026-11-03T10:00:00Z'],
      ['teammate-t2', 'Task t2', 'task', null, '2026-11-10T08:00:00Z'],
    ]);
  });

  it('names one row at the wide size and keeps the notes for the larger ones', () => {
    const wide = face('wide', DRAFTS, TASKS);
    expect(wide).toMatchObject({ rows: [{ id: 'approval-dead' }], hiddenCount: 3, notes: [] });
  });

  it('never counts a draft only leadership may decide, and says who can', () => {
    const others = [
      draft('a', 'donors', '2026-11-09T09:00:00Z', 'none'),
      draft('b', 'grants', '2026-11-09T10:00:00Z', 'none'),
    ];
    expect(face('tall', others, [TASKS[0]])).toMatchObject({
      figure: { value: 1, unit: 'thing' },
      line: '1 task from a teammate',
      counts: { drafts: 0, tasks: 1 },
      oldest: 'Oldest has waited 2 days',
      notes: [NOTE, 'Leadership decides 2 Phil drafts. You can read them.'],
    });
    expect(face('large', others.slice(0, 1))).toMatchObject({
      notes: [NOTE, 'Leadership decides 1 Phil draft. You can read it.'],
    });
  });

  it('shows zero as a real answer', () => {
    expect(face('large')).toEqual({
      state: 'ready',
      figure: { value: 0, unit: 'things' },
      line: 'Nothing is waiting on you.',
      counts: { drafts: 0, tasks: 0 },
      needsPerson: false,
      oldest: null,
      split: [],
      rows: [],
      hiddenCount: 0,
      notes: [NOTE],
    });
  });

  it('says the oldest came in today, and skips a date it cannot read', () => {
    const fresh = [task('t4', 'open', '2026-11-10T07:00:00Z'), task('t5', 'open', 'not a date')];
    expect(face('wide', [], fresh)).toMatchObject({
      figure: { value: 2, unit: 'things' },
      oldest: 'The oldest came in today',
    });
  });

  it('returns the full un-truncated queue via waitingQueue for stencil row budgeting', () => {
    const base = homePageFixture({}, NOW);
    const extraDrafts = [
      ...DRAFTS,
      draft('d3', 'donors', '2026-11-09T11:00:00Z'),
      draft('d4', 'programs', '2026-11-09T12:00:00Z'),
      draft('other', 'grants', '2026-11-09T13:00:00Z', 'none'),
    ];
    const queue = waitingQueue({
      ledger: { ...base.ledger, approvals: extraDrafts },
      myTasks: TASKS,
      reads: base.reads,
    });
    expect(queue.state).toBe('ready');
    if (queue.state !== 'ready') return;
    expect(queue.rows).toHaveLength(6);
    expect(queue.counts).toEqual({ drafts: 4, tasks: 2 });
    expect(queue.others).toBe(1);

    const loadingQueue = waitingQueue({
      ledger: base.ledger,
      myTasks: [],
      reads: { ...base.reads, ledger: LOADING },
    });
    expect(loadingQueue).toEqual({ state: 'loading' });
  });
});
