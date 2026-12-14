import { describe, expect, it } from 'vitest';
import type { AgentTaskRecord } from '@features/agent-tasks';
import type { HomeLedger, HomeRead } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { philFace, type PhilFace } from './philFace';

const NOW = new Date('2026-11-10T12:00:00Z');
const NOTE = 'How much Phil may do on its own is set on each task, on the page it runs on.';

/** A finished run by default. Fields the face never reads are left out. */
const record = (id: string, over: Partial<AgentTaskRecord> = {}): AgentTaskRecord =>
  ({
    ...{ id, title: `Run ${id}`, status: 'done', resolution: 'executed', workspaceTabId: 'phil' },
    ...{ createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', ...over },
  }) as AgentTaskRecord;

const running = { status: 'running', resolution: null, createdAt: '2026-11-10T11:00:00Z' } as const;
const SCAN = record('job:scan', { ...running, workspaceTabId: 'grants' });
const DECLINED = record('declined', { resolution: 'rejected', resolvedAt: '2026-11-09T10:00:00Z' });
const FAILED = record('job:match', {
  status: 'failed',
  resolution: 'failed',
  workspaceTabId: 'financials',
  updatedAt: '2026-11-09T09:00:00Z',
  failureNote: 'The bank feed timed out.',
});
const THANKS = record('work_item:thanks', {
  workspaceTabId: 'donors',
  resolvedAt: '2026-11-08T10:00:00Z',
  description: 'Sent the note Phil drafted. It names his first gift.',
});
const OLD = record('job:old', { resolution: 'completed', resolvedAt: '2026-10-31T10:00:00Z' });
const LEDGER = { running: [SCAN], recent: [DECLINED, FAILED, THANKS, OLD] };

function face(size: 'wide' | 'large', ledger: Partial<HomeLedger> = {}, read?: HomeRead): PhilFace {
  const base = homePageFixture({}, NOW);
  const reads = read ? { ...base.reads, ledger: read } : base.reads;
  return philFace({ ledger: { ...base.ledger, ...ledger }, reads }, size, NOW);
}

describe('philFace', () => {
  it('waits for the ledger, says when it failed, and says when Phil has no record here', () => {
    expect(face('wide', {}, { state: 'loading', error: null })).toEqual({ state: 'loading' });
    expect(face('wide', {}, { state: 'failed', error: 'down' })).toEqual({
      state: 'failed',
      sentence: 'Could not load what Phil ran.',
    });
    expect(face('large')).toEqual({
      state: 'empty',
      sentence: 'Finished drafts and jobs Phil carries out for this organization show up here.',
    });
  });

  it('counts what ran in seven days, leaving out what was declined, and flags a failure', () => {
    const large = face('large', LEDGER);
    expect(large).toMatchObject({
      state: 'ready',
      figure: { value: 2, unit: 'runs in the last seven days' },
      line: '1 failed and needs a look.',
      needsPerson: true,
      hiddenCount: 0,
      note: NOTE,
    });
    const rows = large.state === 'ready' ? large.rows : [];
    expect(rows[0]).toEqual({
      id: 'job:scan',
      title: 'Run job:scan',
      tab: 'grants',
      status: 'running',
      at: '2026-11-10T11:00:00Z',
      detail: null,
    });
    expect(rows.map((row) => [row.id, row.tab, row.status, row.at, row.detail])).toEqual([
      ['job:scan', 'grants', 'running', '2026-11-10T11:00:00Z', null],
      ['job:match', 'financials', 'failed', '2026-11-09T09:00:00Z', 'The bank feed timed out.'],
      ['work_item:thanks', 'donors', 'done', '2026-11-08T10:00:00Z', 'Sent the note Phil drafted.'],
    ]);
  });

  it('names two runs at the wide size, with no room for the note', () => {
    const wide = face('wide', LEDGER);
    expect(wide).toMatchObject({ hiddenCount: 1, note: null });
    const ids = wide.state === 'ready' ? wide.rows.map((row) => row.id) : [];
    expect(ids).toEqual(['job:scan', 'job:match']);
  });

  it('shows zero as a real answer, and says what is running', () => {
    const pending = record('work_item:ask', { status: 'needs_approval', resolution: null });
    expect(face('wide', { approvals: [pending], recent: [OLD] })).toMatchObject({
      figure: { value: 0, unit: 'runs in the last seven days' },
      line: 'Nothing ran in the last seven days.',
      needsPerson: false,
      rows: [],
      hiddenCount: 0,
    });
    expect(face('wide', { running: [SCAN, SCAN] })).toMatchObject({ line: '2 are running.' });
    expect(face('wide', { recent: [THANKS] })).toMatchObject({
      figure: { value: 1, unit: 'run in the last seven days' },
      line: 'Nothing is running now.',
    });
  });
});
