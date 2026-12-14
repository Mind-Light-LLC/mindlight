import { describe, expect, it } from 'vitest';
import { citationLinks } from './widgetCitations';
import {
  allowanceLine,
  NOT_RUN_YET,
  resultText,
  scheduleWords,
  sourceLine,
  runTone,
  statusLine,
  taskCostLine,
  whenItRuns,
} from './widgetCopy';
import type { WidgetLatestRun } from './widgetTypes';

const NOW = new Date(2026, 9, 9, 9, 0);

const run = (overrides: Partial<WidgetLatestRun> = {}): WidgetLatestRun => ({
  status: 'delivered',
  finishedAt: new Date(2026, 9, 9, 6, 0).toISOString(),
  createdAt: new Date(2026, 9, 9, 5, 59).toISOString(),
  summary: '2 funds must be spent by Nov 30.',
  citations: [],
  ...overrides,
});

describe('allowanceLine', () => {
  it('says what is left when the plan allowance is known', () => {
    expect(allowanceLine({ usedUnits: 6, includedUnits: 15, planName: 'Plus' })).toBe(
      '9 of 15 tasks left this month on Plus · tools are free',
    );
  });

  it('never claims a remainder it cannot know', () => {
    expect(allowanceLine({ usedUnits: 1, includedUnits: null, planName: null })).toBe(
      '1 task used this month · tools are free',
    );
  });

  it('never goes below zero left', () => {
    expect(allowanceLine({ usedUnits: 20, includedUnits: 15, planName: null })).toBe(
      '0 of 15 tasks left this month · tools are free',
    );
  });

  it('prints nothing while the read is unknown', () => {
    expect(allowanceLine(null)).toBeNull();
  });
});

describe('task meta', () => {
  it('names the cost by level and size', () => {
    expect(taskCostLine({ level: 'suggest', units: 4 })).toBe('Task · free at Suggest');
    expect(taskCostLine({ level: 'approve', units: 1 })).toBe('Task · uses 1 included task a run');
    expect(taskCostLine({ level: 'auto', units: 4 })).toBe(
      'Task · large, uses 4 included tasks a run',
    );
  });

  it('names who built it', () => {
    expect(sourceLine({ kind: 'mind_light' })).toBe('Built by Mind Light');
    expect(sourceLine({ kind: 'your_team' })).toBe('Built by your team');
    expect(sourceLine({ kind: 'other_org', orgName: 'Harbor House' })).toBe(
      'Shared by Harbor House',
    );
  });

  it('reads common schedules in plain words and refuses to guess the rest', () => {
    expect(scheduleWords('0 6 * * 1')).toBe('every Monday');
    expect(scheduleWords('0 2 * * *')).toBe('every day');
    expect(scheduleWords('0 9 1 * *')).toBe('on the 1st of each month');
    expect(scheduleWords('*/5 * * * *')).toBe('on a schedule');
    expect(whenItRuns(null, { event: 'gift.received' })).toBe('when a gift arrives');
    expect(whenItRuns(null, { event: 'case.intake_submitted' })).toBe(
      'when a case intake is submitted',
    );
    expect(whenItRuns(null, { event: 'verification.expiring' })).toBe(
      'when an eligibility verification nears expiry',
    );
    expect(whenItRuns(null, { event: 'verification.proof_completed' })).toBe(
      'when verification proof completes',
    );
    expect(whenItRuns(null, { event: 'disbursement.proof_locked' })).toBe(
      'when a disbursement is proof-locked',
    );
    expect(whenItRuns('0 6 * * 5', { event: 'gift.received' })).toBe('every Friday');
    expect(whenItRuns(null, null)).toBe('when you run it');
  });
});

describe('result and status', () => {
  it('is honest about a task that never ran', () => {
    expect(resultText(null)).toBeNull();
    expect(statusLine(null, NOW)).toBe(NOT_RUN_YET);
  });

  it('shows the result and when it ran', () => {
    expect(resultText(run())).toBe('2 funds must be spent by Nov 30.');
    expect(statusLine(run(), NOW)).toMatch(/^Last run today, 6:00/);
  });

  it('never presents a failed or empty run as a result', () => {
    expect(resultText(run({ status: 'failed', summary: null }))).toBe(
      'This run did not produce a result.',
    );
    expect(statusLine(run({ status: 'failed' }), NOW)).toMatch(/^Last run failed today/);
    expect(resultText(run({ summary: '  ' }))).toBe(
      'Phil finished this run with nothing to report.',
    );
    expect(statusLine(run({ status: 'running', finishedAt: null }), NOW)).toBe('Running now');
  });

  it('says a run that staged work is waiting on the person, not finished', () => {
    const waiting = run({ status: 'awaiting_approval', summary: null });
    expect(statusLine(waiting, NOW)).toMatch(/^Waiting for your approval since today/);
    expect(resultText(waiting)).toBe('Phil prepared work that needs your approval.');
  });

  it('gives failed and waiting runs a tone that differs from a healthy run', () => {
    expect(runTone(run())).toBe('normal');
    expect(runTone(null)).toBe('normal');
    expect(runTone(run({ status: 'failed' }))).toBe('problem');
    expect(runTone(run({ status: 'awaiting_approval' }))).toBe('attention');
  });
});

describe('citationLinks', () => {
  it('links each workspace once and shows unlinked sources plainly', () => {
    expect(
      citationLinks([
        { kind: 'program', programId: 'p1' },
        { kind: 'program', programId: 'p2' },
        { kind: 'donation', donationId: 'd1' },
        { kind: 'web', url: 'https://example.org' },
        'not a citation',
      ]),
    ).toEqual([
      { key: 'Programs', label: 'Programs', navTarget: 'programs' },
      { key: 'Donations', label: 'Donations', navTarget: 'donors' },
      { key: 'A web page', label: 'A web page', navTarget: null },
    ]);
  });

  it('reads anything that is not an array as no citations', () => {
    expect(citationLinks(null)).toEqual([]);
    expect(citationLinks({ kind: 'program' })).toEqual([]);
  });
});
