import { describe, expect, it, vi } from 'vitest';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { homePageFixture } from '../../data/homePageFixture';
import {
  buildPhilExpandedModel,
  buildPhilRunOutputBody,
  collectPhilRunEntries,
  filterPhilRunEntries,
  statusTextForPhilRun,
} from './philExpanded';

vi.mock('@features/agent-tasks', () => ({
  workspaceLabelForTab: (tab: string) => (tab === 'grants' ? 'Grants' : 'Programs'),
}));

const record = (id: string, over: Partial<AgentTaskRecord>) =>
  ({
    id,
    title: `Run ${id}`,
    workspaceTabId: 'grants',
    description: 'Verified output.',
    ...over,
  }) as AgentTaskRecord;

describe('philExpanded', () => {
  const running = record('r1', { status: 'running', createdAt: '2026-11-10T09:00:00Z' });
  const approval = record('a1', {
    status: 'needs_approval',
    workspaceTabId: 'programs',
    createdAt: '2026-11-10T08:00:00Z',
  });
  const done = record('d1', {
    status: 'done',
    resolution: 'executed',
    resolvedAt: '2026-11-09T11:00:00Z',
  });
  const failed = record('f1', {
    status: 'done',
    resolution: 'failed',
    resolvedAt: '2026-11-08T11:00:00Z',
    failureNote: 'Timed out.',
  });

  const fixture = homePageFixture({
    ledger: { approvals: [approval], running: [running], recent: [done, failed] },
  });

  it('maps status text and output body cleanly', () => {
    expect(statusTextForPhilRun(running)).toBe('Running');
    expect(statusTextForPhilRun(approval)).toBe('Needs OK');
    expect(statusTextForPhilRun(done)).toBe('Done');
    expect(statusTextForPhilRun(failed)).toBe('Failed');
    expect(buildPhilRunOutputBody(failed, 'Grants')).toContain('Timed out.');
  });

  it('builds stacked bars by day and by workspace with lens filtering', () => {
    const entries = collectPhilRunEntries(fixture);
    expect(entries).toHaveLength(4);
    expect(filterPhilRunEntries(entries, 'running')).toHaveLength(1);

    const byDay = buildPhilExpandedModel({
      data: fixture,
      visibility: 'full',
      lens: 'all',
      groupView: 'day',
      receipt: null,
      handlers: {},
    });
    expect(byDay.graph?.kind).toBe('bars');
    if (byDay.graph?.kind === 'bars') {
      expect(byDay.graph.data.ax).toEqual(['11/8', '11/9', '11/10']);
      expect(byDay.graph.data.cols).toEqual([
        [0, 0, 1],
        [0, 0, 1],
        [1, 1, 0],
      ]);
    }
    expect(byDay.metrics.map((m) => m.label)).toEqual([
      'Running',
      'Needs OK',
      'Completed',
      'Latest run',
    ]);
    expect(byDay.headerActions?.map((a) => a.id)).toContain('open-latest');

    const byWorkspace = buildPhilExpandedModel({
      data: fixture,
      visibility: 'full',
      lens: 'all',
      groupView: 'workspace',
      receipt: null,
      handlers: {},
    });
    expect(byWorkspace.graph?.kind).toBe('bars');
    if (byWorkspace.graph?.kind === 'bars') {
      expect(byWorkspace.graph.data.ax).toEqual(['Grants', 'Programs']);
    }
  });

  it('returns honest empty state when no runs exist and aggregate-only in summary', () => {
    const empty = buildPhilExpandedModel({
      data: homePageFixture(),
      visibility: 'full',
      lens: 'all',
      groupView: 'day',
      receipt: null,
      handlers: {},
    });
    expect(empty.graph).toBeNull();
    expect(empty.metrics).toEqual([]);
    expect(empty.zeroLine).toBe('Nothing has run in this view yet.');

    const summary = buildPhilExpandedModel({
      data: fixture,
      visibility: 'summary',
      lens: 'all',
      groupView: 'day',
      receipt: null,
      handlers: {},
    });
    expect(summary.lens).toBeUndefined();
    expect(summary.views).toBeUndefined();
    expect(summary.callout.eyebrow).toBe('Totals only');
    expect(summary.graph?.kind).toBe('bars');
    if (summary.graph?.kind === 'bars') {
      expect(summary.graph.data.ax).toEqual(['All runs']);
    }
  });
});
