import { describe, expect, it } from 'vitest';
import type { PhilAgentTask, PhilNotifyPrefs } from '@api';
import {
  clockTime,
  contractChannels,
  initialChoice,
  offeredChannels,
  percentDone,
  proposalKey,
  stepRows,
  taskResultPath,
  textChannelFor,
  timeLeftLabel,
  trayStatusLine,
} from './backgroundTaskModel';

function task(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  return {
    id: 't-1',
    threadId: null,
    title: 'Draft reports',
    kind: 'grant_reports',
    status: 'running',
    stepsTotal: 3,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: '2026-12-09T18:00:00.000Z',
    finishedAt: null,
    createdAt: '2026-12-09T18:00:00.000Z',
    updatedAt: '2026-12-09T18:05:00.000Z',
    ...over,
  };
}

const prefs = (sms: boolean, email: boolean) =>
  ({ smsEnabled: sms, emailEnabled: email }) as PhilNotifyPrefs;

describe('backgroundTaskModel', () => {
  it('offers only the channels that are on, and none before the prefs read', () => {
    expect(offeredChannels(null)).toEqual([]);
    expect(offeredChannels(prefs(true, false))).toEqual(['text']);
    expect(offeredChannels(prefs(true, true))).toEqual(['text', 'email']);
    expect(offeredChannels(prefs(false, true))).toEqual(['email']);
    expect(initialChoice(['inbox', 'imessage', 'email'], ['email'])).toEqual(['email']);
    expect(initialChoice(['inbox', 'sms'], ['text', 'email'])).toEqual(['text']);
    expect(initialChoice(undefined, ['text'])).toEqual([]);
  });

  it('sends Text to the phone channel the person set up', () => {
    const withImessage = { ...prefs(false, false), imessageEnabled: true } as PhilNotifyPrefs;
    expect(textChannelFor(null)).toBeNull();
    expect(textChannelFor(prefs(false, true))).toBeNull();
    expect(textChannelFor(prefs(true, false))).toBe('sms');
    expect(textChannelFor(withImessage)).toBe('imessage');
    expect(offeredChannels(withImessage)).toEqual(['text']);
    expect(contractChannels(['text', 'email', 'text'], prefs(true, true))).toEqual([
      'sms',
      'email',
    ]);
    expect(contractChannels(['text', 'email'], withImessage)).toEqual(['imessage', 'email']);
    expect(contractChannels(['text'], prefs(false, false))).toEqual([]);
  });

  it('keys one proposal the same way every time', () => {
    const block = {
      kind: 'background_task' as const,
      title: 'A',
      taskKind: 'a',
      steps: ['one'],
      estimatedMinutes: 5,
      notifyChannels: ['inbox' as const],
    };
    expect(proposalKey(block)).toBe(proposalKey({ ...block }));
    expect(proposalKey(block)).not.toBe(proposalKey({ ...block, title: 'B' }));
    // The Start endpoint refuses a key outside 8 to 128 chars of [A-Za-z0-9_.:+/=-].
    expect(proposalKey({ ...block, title: '', taskKind: '', steps: [] })).toMatch(
      /^[A-Za-z0-9_.:+/=-]{8,128}$/,
    );
    expect(taskResultPath('t 1')).toBe('/dashboard?task=t%201');
  });

  it('marks steps done, active, queued and stopped from the counts', () => {
    const rows = stepRows(['Read', 'Draft', 'Queue'], task());
    expect(rows.map((r) => r.state)).toEqual(['done', 'active', 'queued']);
    expect(rows[1]?.time).toBe(clockTime('2026-12-09T18:05:00.000Z'));
    const stopped = stepRows(['Read', 'Draft'], task({ status: 'stopped' }));
    // The row's own count wins over a shorter plan; the missing label is numbered.
    expect(stopped.map((r) => r.state)).toEqual(['done', 'stopped', 'queued']);
    expect(stopped[2]?.label).toBe('Step 3');
    const finishedAt = '2026-12-09T18:20:00.000Z';
    const done = stepRows(['Read'], task({ status: 'done', stepsTotal: 1, finishedAt }));
    expect(done).toEqual([{ label: 'Read', state: 'done', time: clockTime(finishedAt) }]);
  });

  it('says progress and time left plainly', () => {
    const now = new Date('2026-12-09T18:10:00.000Z');
    expect(percentDone(task(), 3)).toBe(33);
    expect(percentDone(task({ status: 'done' }), 3)).toBe(100);
    expect(timeLeftLabel(task({ status: 'queued' }), 20, now)).toBe('Waiting to start');
    expect(timeLeftLabel(task(), 20, now)).toBe('About 10 min left');
    expect(timeLeftLabel(task(), 5, now)).toBe('Finishing up');
    expect(timeLeftLabel(task({ etaSeconds: 600 }), null, now)).toBe('About 5 min left');
    expect(clockTime('not a date')).toBe('');
  });

  it('writes one tray line per state', () => {
    const now = new Date('2026-12-09T18:10:00.000Z');
    expect(trayStatusLine(task(), now)).toBe('1 of 3 steps');
    expect(trayStatusLine(task({ stopRequestedAt: '2026-12-09T18:06:00Z' }), now)).toBe(
      'Stopping after this step',
    );
    expect(trayStatusLine(task({ status: 'done', needsReviewCount: 2 }), now)).toMatch(/2/);
  });
});
