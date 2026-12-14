import { describe, expect, it } from 'vitest';
import type { PhilJobRow, PhilTranscriptRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { buildActivityRows } from './philPageActivity';
import {
  buildDoors,
  buildReachGroups,
  buildWorkingRows,
  canControlPhil,
  cancellableJobIdOf,
  canReadTurnLog,
  clip,
  countActiveSeats,
  doorLabel,
  turnActorLabel,
  turnResult,
  formatStarted,
  formatWhen,
  isPhilOverviewTab,
  readJobProgress,
  statusPill,
  briefLine,
} from './philPageModel';

const record = (over: Partial<AgentTaskRecord>): AgentTaskRecord => ({
  id: 'job:j1',
  source: 'job',
  sourceRowId: 'j1',
  status: 'running',
  title: 'Board packet',
  description: null,
  currentStep: 'Processing task steps...',
  workspaceTabId: 'phil',
  createdAt: '2026-11-13T17:00:00Z',
  updatedAt: '2026-11-13T17:05:00Z',
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  draftExecutable: true,
  canDecide: false,
  canRedraft: false,
  entityVersion: null,
  observedClock: null,
  changesSinceProposal: null,
  orgClockAtLoad: null,
  ...over,
});

const job = (over: Partial<PhilJobRow>): PhilJobRow => ({
  attempts: 1,
  created_at: '2026-11-13T17:00:00Z',
  error: null,
  finished_at: null,
  id: 'j1',
  idempotency_key: null,
  job_type: 'board_packet',
  lane: 'worker',
  locked_by: null,
  locked_until: null,
  max_attempts: 3,
  nonprofit_id: 'np-1',
  payload: {},
  progress: {},
  result: null,
  run_after: '2026-11-13T17:00:00Z',
  started_at: '2026-11-13T17:01:00Z',
  status: 'processing',
  updated_at: '2026-11-13T17:05:00Z',
  user_id: 'u-1',
  ...over,
});

describe('readJobProgress', () => {
  it('reads the counts a handler reports and trims its message', () => {
    expect(readJobProgress({ done: 3, total: 5, message: ' Pulling outcomes ' })).toEqual({
      done: 3,
      total: 5,
      message: 'Pulling outcomes',
    });
    expect(readJobProgress({ done: 9, total: 5 })).toEqual({ done: 5, total: 5, message: null });
  });

  it('returns null for anything it cannot honestly draw as a bar', () => {
    for (const bad of [null, [], 'x', {}, { done: '3', total: 5 }, { done: 1, total: 0 }]) {
      expect(readJobProgress(bad)).toBeNull();
    }
    expect(readJobProgress({ done: -1, total: 5 })).toBeNull();
    expect(readJobProgress({ done: Number.NaN, total: 5 })).toBeNull();
  });
});

describe('buildWorkingRows', () => {
  it('joins each running job to the progress it reported', () => {
    const rows = buildWorkingRows(
      [record({})],
      [job({ progress: { done: 61, total: 88, message: 'Matching gifts' } })],
    );
    expect(rows).toEqual([
      {
        id: 'job:j1',
        title: 'Board packet',
        progress: { done: 61, total: 88, message: 'Matching gifts' },
        note: 'Matching gifts',
        since: '2026-11-13T17:01:00Z',
        queued: false,
      },
    ]);
  });

  it('never borrows the ledger canned job phrase, and marks a queued job', () => {
    const [silent] = buildWorkingRows([record({})], [job({})]);
    expect(silent?.note).toBeNull();
    const [queued] = buildWorkingRows([record({})], [job({ status: 'pending', started_at: null })]);
    expect(queued).toMatchObject({ queued: true, note: 'Waiting to start', since: null });
  });

  it('keeps an approved action in its own words, timed from when it moved', () => {
    const [row] = buildWorkingRows(
      [
        record({
          id: 'work_item:w1',
          source: 'work_item',
          currentStep: 'Executing approved action',
        }),
      ],
      [],
    );
    expect(row).toMatchObject({ note: 'Executing approved action', since: '2026-11-13T17:05:00Z' });
  });
});

describe('turn log rows', () => {
  it('names each door and each result in plain words', () => {
    expect(doorLabel('web')).toBe('Workspace');
    expect(doorLabel('imessage')).toBe('iMessage');
    expect(doorLabel('slack')).toBe('slack');
    expect(doorLabel(' ')).toBe('Not recorded');
    expect(turnResult('completed')).toEqual({ label: 'Answered', tone: 'done' });
    expect(turnResult('clarify').tone).toBe('wait');
    expect(turnResult('weird')).toEqual({ label: 'Recorded as weird', tone: 'off' });
    expect(turnResult('')).toEqual({ label: 'No result recorded', tone: 'off' });
  });

  it('clips a long question at a word, on one line', () => {
    expect(clip('  short\nquestion ')).toBe('short question');
    const long = clip('word '.repeat(40), 30);
    expect(long.length).toBeLessThanOrEqual(30);
    expect(long.endsWith('word…')).toBe(true);
  });

  it('builds one row per turn with actor attribution and never prints an empty question', () => {
    const turn: PhilTranscriptRow = {
      id: 't1',
      createdAt: '2026-11-13T18:00:00Z',
      userId: 'u-maya',
      question: '',
      answer: 'a',
      skill: null,
      model: null,
      status: 'completed',
      channel: 'sms',
    };
    expect(
      buildActivityRows([turn], [{ profile_id: 'u-maya', full_name: 'Maya Chen' }], 'u-other'),
    ).toEqual([
      {
        id: 't1',
        createdAt: '2026-11-13T18:00:00Z',
        who: 'Maya Chen',
        door: 'SMS',
        asked: 'No question recorded',
        question: 'No question recorded',
        reply: 'a',
        result: {
          kind: 'completed',
          label: 'Answered',
          tone: 'done',
          reason: 'The turn log recorded this turn as completed.',
        },
        sessionKey: 'u-maya|sms',
        latencyMs: null,
        citationCount: null,
      },
    ]);
    expect(turnActorLabel(null)).toBe('Not recorded');
    expect(turnActorLabel('u-me', [], 'u-me')).toBe('You');
    expect(turnActorLabel('38ec91c1-4080-4a38-b386-8e66a6c80a21')).toBe('User 38ec91c1');
  });
});

describe('operator leadership and job cancel helpers', () => {
  it('extracts cancellable job ids only from phil_jobs rows', () => {
    expect(cancellableJobIdOf({ id: 'job:j-42' })).toBe('j-42');
    expect(cancellableJobIdOf({ id: 'work_item:w-1' })).toBeNull();
  });

  it('mirrors leadership roles for guardrails and job cancel controls', () => {
    expect(
      canControlPhil(
        [{ profile_id: 'u-1', status: 'active', role: 'executive_director' }],
        'u-1',
        false,
      ),
    ).toBe(true);
    expect(
      canControlPhil(
        [{ profile_id: 'u-1', status: 'active', role: 'staff', operator_role: 'admin' }],
        'u-1',
        false,
      ),
    ).toBe(true);
    expect(
      canControlPhil(
        [{ profile_id: 'u-1', status: 'active', role: 'staff', operator_role: 'operator' }],
        'u-1',
        false,
      ),
    ).toBe(false);
    expect(statusPill({ kind: 'ready', waiting: 0, working: 1 }, true)).toBe('Paused');
  });
});

describe('canReadTurnLog mirrors the live phil_turns policy', () => {
  const tier = (role: string | null) => ({ founder: 0, admin: 1, staff: 3 })[role ?? ''] ?? 99;
  const seat = (over: Record<string, unknown>) => ({
    profile_id: 'u-1',
    status: 'active',
    role: 'staff',
    operator_role: null,
    ...over,
  });

  it('admits an owner or admin operator role, in any case', () => {
    expect(canReadTurnLog([seat({ operator_role: 'owner' })], 'u-1', tier)).toBe(true);
    expect(canReadTurnLog([seat({ operator_role: 'Admin' })], 'u-1', tier)).toBe(true);
  });

  it('falls back to the role tier only when no operator role is set', () => {
    expect(canReadTurnLog([seat({ role: 'founder' })], 'u-1', tier)).toBe(true);
    expect(canReadTurnLog([seat({ role: 'founder', operator_role: '' })], 'u-1', tier)).toBe(true);
    expect(canReadTurnLog([seat({ role: 'founder', operator_role: 'member' })], 'u-1', tier)).toBe(
      false,
    );
    expect(canReadTurnLog([seat({})], 'u-1', tier)).toBe(false);
  });

  it('refuses an inactive seat, another person, no viewer and no team', () => {
    expect(canReadTurnLog([seat({ operator_role: 'owner', status: 'invited' })], 'u-1', tier)).toBe(
      false,
    );
    expect(canReadTurnLog([seat({ operator_role: 'owner' })], 'u-2', tier)).toBe(false);
    expect(canReadTurnLog([seat({ operator_role: 'owner' })], null, tier)).toBe(false);
    expect(canReadTurnLog(null, 'u-1', tier)).toBe(false);
  });

  it('agrees with the real team tiers for a founder and a volunteer', () => {
    expect(canReadTurnLog([seat({ role: 'founder' })], 'u-1', getTeamRoleTier)).toBe(true);
    expect(canReadTurnLog([seat({ role: 'volunteer' })], 'u-1', getTeamRoleTier)).toBe(false);
  });
});

describe('doors and who can reach Phil', () => {
  it('states each door from what the product enforces, with no Slack door', () => {
    const doors = buildDoors({ textOnPlan: true, agentAccess: true, agentKeys: 1 });
    expect(doors.map((d) => d.id)).toEqual(['workspace', 'imessage', 'text', 'agents']);
    expect(doors.find((d) => d.id === 'agents')?.detail).toContain('1 key connected.');
    const blocked = buildDoors({ textOnPlan: false, agentAccess: false, agentKeys: null });
    expect(blocked.find((d) => d.id === 'text')).toMatchObject({
      status: 'Not on your plan',
      tone: 'off',
    });
    expect(blocked.find((d) => d.id === 'agents')).toMatchObject({ status: 'Off', tone: 'off' });
  });

  it('never reads an unknown door as off', () => {
    const unknown = buildDoors({ textOnPlan: null, agentAccess: null, agentKeys: null });
    for (const id of ['text', 'agents']) {
      expect(unknown.find((d) => d.id === id)).toMatchObject({
        status: 'No data yet',
        tone: 'unknown',
      });
    }
    expect(
      buildDoors({ textOnPlan: true, agentAccess: true, agentKeys: null })[3]?.detail,
    ).toContain('Approvers can see');
  });

  it('counts active seats only, and says no data before the team loads', () => {
    expect(countActiveSeats([{ status: 'active' }, { status: 'invited' }, null])).toBe(1);
    expect(countActiveSeats(undefined)).toBeNull();
    const groups = buildReachGroups(null, false);
    expect(groups.map((g) => g.count)).toEqual([
      'No data yet',
      'Set up per program',
      'Not connected',
    ]);
    expect(groups[0]?.doors).toEqual(['Workspace', 'iMessage']);
    expect(buildReachGroups(1, true)[0]).toMatchObject({ count: '1 person' });
    expect(buildReachGroups(3, true)[0]?.doors).toContain('WhatsApp');
  });
});

describe('brief and status pill', () => {
  it('says what waits, then what runs, and counts nothing it has not read', () => {
    expect(briefLine({ kind: 'ready', waiting: 3, working: 2 })).toEqual({
      strong: '3 approvals are waiting.',
      rest: ' Phil is working on 2 things right now.',
    });
    expect(briefLine({ kind: 'ready', waiting: 1, working: 0 }).strong).toBe(
      '1 approval is waiting.',
    );
    expect(briefLine({ kind: 'ready', waiting: 0, working: 1 })).toEqual({
      strong: 'Nothing waits on a decision.',
      rest: ' Phil is working on 1 thing right now.',
    });
    expect(briefLine({ kind: 'error' }).strong).toBe('');
    expect(briefLine({ kind: 'loading' }).rest).toMatch(/^Reading/);
  });

  it('shows a status only once the ledger has answered', () => {
    expect(statusPill({ kind: 'loading' })).toBeNull();
    expect(statusPill({ kind: 'error' })).toBeNull();
    expect(statusPill({ kind: 'ready', waiting: 2, working: 0 })).toBe('Standing by');
    expect(statusPill({ kind: 'ready', waiting: 0, working: 2 })).toBe('Working on 2 things');
  });
});

describe('time words', () => {
  const now = new Date(2026, 10, 13, 11, 0);

  it('gives a time of day for today and a date otherwise', () => {
    expect(formatWhen(new Date(2026, 10, 13, 10, 52).toISOString(), now)).toMatch(/^10:52\sAM$/);
    expect(formatWhen(new Date(2026, 10, 12, 9, 0).toISOString(), now)).toBe('Nov 12');
    expect(formatWhen('not a date', now)).toBe('Time not recorded');
  });

  it('says how long ago a run started, and nothing when it cannot know', () => {
    const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
    expect(formatStarted(null, now)).toBeNull();
    expect(formatStarted(ago(-60_000), now)).toBeNull();
    expect(formatStarted(ago(20_000), now)).toBe('started just now');
    expect(formatStarted(ago(9 * 60_000), now)).toBe('started 9 min ago');
    expect(formatStarted(ago(2 * 3_600_000), now)).toBe('started 2 hours ago');
    expect(formatStarted(ago(26 * 3_600_000), now)).toBe('started 1 day ago');
  });

  it('owns exactly one address inside the phil tab', () => {
    expect(isPhilOverviewTab('phil:overview')).toBe(true);
    expect(isPhilOverviewTab('phil')).toBe(false);
    expect(isPhilOverviewTab(undefined)).toBe(false);
  });
});
