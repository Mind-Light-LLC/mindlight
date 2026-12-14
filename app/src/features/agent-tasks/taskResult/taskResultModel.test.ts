import { describe, expect, it } from 'vitest';
import type { PhilAgentTask } from '@api';
import type { AgentTaskRecord } from '../types';
import { cleanTaskId } from './taskParam';
import {
  askPhilPrompt,
  durationLabel,
  followUpChips,
  groupTaskWorkItems,
  progressLine,
  taskMetaLine,
} from './taskResultModel';

const ID = '0B7C2C1E-5A3F-4D8E-9A51-2F6B8D1C4E7A';

const task = (over: Partial<PhilAgentTask> = {}): PhilAgentTask => ({
  id: ID.toLowerCase(),
  threadId: null,
  title: 'Q4 board report',
  kind: 'report',
  status: 'done',
  stepsTotal: 4,
  stepsDone: 4,
  etaSeconds: null,
  notifyChannels: ['inbox'],
  resultSummary: null,
  needsReviewCount: 0,
  stopRequestedAt: null,
  startedAt: '2026-12-09T17:00:00.000Z',
  finishedAt: '2026-12-09T18:05:00.000Z',
  createdAt: '2026-12-09T16:59:00.000Z',
  updatedAt: '2026-12-09T18:05:00.000Z',
  ...over,
});

const rec = (over: Partial<AgentTaskRecord>): AgentTaskRecord =>
  ({ source: 'work_item', status: 'needs_approval', resolution: null, ...over }) as AgentTaskRecord;

describe('task result model', () => {
  it('accepts a task id or its run key and refuses anything else', () => {
    expect(cleanTaskId(ID)).toBe(ID.toLowerCase());
    expect(cleanTaskId(`agent:${ID}`)).toBe(ID.toLowerCase());
    expect(cleanTaskId('1; drop table')).toBeNull();
    expect(cleanTaskId(null)).toBeNull();
  });

  it('labels durations the way a person says them', () => {
    const t0 = '2026-12-09T17:00:00.000Z';
    expect(durationLabel(t0, '2026-12-09T17:00:30.000Z')).toBe('under a minute');
    expect(durationLabel(t0, '2026-12-09T17:05:00.000Z')).toBe('5 min');
    expect(durationLabel(t0, '2026-12-09T18:00:00.000Z')).toBe('1 h');
    expect(durationLabel(t0, '2026-12-09T18:05:00.000Z')).toBe('1 h 5 min');
    expect(durationLabel(t0, null)).toBeNull();
    expect(durationLabel('2026-12-09T18:00:00.000Z', t0)).toBeNull();
  });

  it('writes the header line for each state', () => {
    expect(taskMetaLine(task())).toMatch(/^Phil · started .+ · finished .+ · ran 1 h 5 min$/);
    expect(taskMetaLine(task({ status: 'stopped' }))).toMatch(/ · ended /);
    expect(taskMetaLine(task({ status: 'queued', startedAt: null }))).toMatch(/^Phil · asked /);
    const running = task({ status: 'running', finishedAt: null });
    expect(taskMetaLine(running, new Date('2026-12-09T17:10:00.000Z'))).toMatch(
      / · running for 10 min$/,
    );
    expect(progressLine(task({ stepsDone: 9 }))).toBe('4 of 4 steps done');
    expect(progressLine(task({ stepsTotal: 0 }))).toBeNull();
  });

  it('sorts staged work into needs you, created and closed', () => {
    const g = groupTaskWorkItems([
      rec({ id: 'a' }),
      rec({ id: 'b', status: 'done', resolution: 'executed' }),
      rec({ id: 'c', status: 'running' }),
      rec({ id: 'd', status: 'done', resolution: 'rejected' }),
      rec({ id: 'e', source: 'job', status: 'running' }),
    ]);
    expect(g.needsYou.map((r) => r.id)).toEqual(['a']);
    expect(g.created.map((r) => r.id)).toEqual(['b', 'c']);
    expect(g.closed.map((r) => r.id)).toEqual(['d']);
  });

  it('offers at most three follow-ups and names the task in the prompt', () => {
    expect(followUpChips(task(), 2)).toEqual([
      'Walk me through what needs me',
      'Summarize what changed',
      'What should I do next?',
    ]);
    expect(followUpChips(task({ status: 'failed' }), 0)[0]).toBe(
      'Pick up where this task left off',
    );
    const prompt = askPhilPrompt(task(), '  What is left?  ');
    expect(prompt.startsWith('What is left?')).toBe(true);
    expect(prompt).toContain(`"Q4 board report" (task ${ID.toLowerCase()}, done)`);
  });
});
