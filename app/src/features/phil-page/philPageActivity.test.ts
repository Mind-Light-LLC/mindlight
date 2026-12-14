import { describe, expect, it } from 'vitest';
import {
  collapseFragments,
  filterByLabel,
  formatLatency,
  formatRecordsRead,
  fragmentRunSummary,
  labelFilters,
  withoutHealthChecks,
  type ActivityRow,
  type TurnLabel,
} from './philPageActivity';

const now = new Date(2026, 10, 13, 21, 0);

const answered: TurnLabel = { kind: 'answered', label: 'Answered', tone: 'done', reason: null };
const LABELS: Record<string, TurnLabel> = {
  answered,
  waiting: { kind: 'waiting', label: 'Waiting on you', tone: 'wait', reason: null },
  fragment: { kind: 'fragment', label: 'Voice fragment', tone: 'off', reason: null },
  health_check: { kind: 'health_check', label: 'Automatic check', tone: 'off', reason: null },
};

const row = (n: number, kind: string, sessionKey = 'u1|web'): ActivityRow => ({
  id: `t${n}`,
  createdAt: new Date(2026, 10, 13, 20, 20 - n).toISOString(),
  who: 'Dana Ruiz',
  door: 'Workspace',
  asked: `Q${n}`,
  question: `Q${n}`,
  reply: null,
  result: LABELS[kind] ?? answered,
  sessionKey,
  latencyMs: null,
  citationCount: null,
});

describe('activity filters', () => {
  it('counts each label present, most first, and filters to one', () => {
    const rows = [row(1, 'answered'), row(2, 'waiting'), row(3, 'answered')];
    expect(labelFilters(rows)).toEqual([
      { label: 'Answered', count: 2, tone: 'done' },
      { label: 'Waiting on you', count: 1, tone: 'wait' },
    ]);
    expect(filterByLabel(rows, 'Waiting on you').map((r) => r.id)).toEqual(['t2']);
    expect(filterByLabel(rows, null)).toHaveLength(3);
  });

  it('hides automatic health checks unless asked for', () => {
    const rows = [row(1, 'answered'), row(2, 'health_check')];
    expect(withoutHealthChecks(rows, false).map((r) => r.id)).toEqual(['t1']);
    expect(withoutHealthChecks(rows, true)).toHaveLength(2);
  });
});

describe('collapseFragments', () => {
  it('folds a run of fragments from one conversation into one group, and leaves a lone one', () => {
    const items = collapseFragments([
      row(1, 'answered'),
      row(2, 'fragment'),
      row(3, 'fragment'),
      row(4, 'fragment'),
      row(5, 'answered'),
      row(6, 'fragment'),
    ]);
    expect(items.map((item) => item.type)).toEqual(['turn', 'fragments', 'turn', 'turn']);
    const group = items[1];
    expect(group?.type === 'fragments' ? group.rows.map((r) => r.id) : []).toEqual([
      't2',
      't3',
      't4',
    ]);
  });

  it('starts a new group when the conversation changes', () => {
    const items = collapseFragments([
      row(1, 'fragment', 'a'),
      row(2, 'fragment', 'a'),
      row(3, 'fragment', 'b'),
      row(4, 'fragment', 'b'),
    ]);
    expect(items.map((item) => item.type)).toEqual(['fragments', 'fragments']);
  });

  it('summarizes a run with its size, person, door and time span', () => {
    const summary = fragmentRunSummary([row(1, 'fragment'), row(2, 'fragment')], now);
    expect(summary.title).toBe('One voice recording, 2 fragments');
    expect(summary.detail).toMatch(/^Dana Ruiz, Workspace, 8:18\sPM to 8:19\sPM$/);
  });
});

describe('turn panel facts', () => {
  it('reads unknown as "Not recorded", never zero, and a known zero as "None"', () => {
    expect(formatLatency(null)).toBe('Not recorded');
    expect(formatLatency(640)).toBe('640 ms');
    expect(formatLatency(4200)).toBe('4.2 seconds');
    expect(formatRecordsRead(null)).toBe('Not recorded');
    expect(formatRecordsRead(0)).toBe('None');
    expect(formatRecordsRead(1)).toBe('1 record');
    expect(formatRecordsRead(3)).toBe('3 records');
  });
});
