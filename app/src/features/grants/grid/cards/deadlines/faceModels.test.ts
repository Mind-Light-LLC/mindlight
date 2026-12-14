import { describe, expect, it } from 'vitest';
import type { GrantApplicationMilestone } from '@api';
import { cardSize, type StencilView } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import type { GrantsPageReads, GrantsRead } from '../../data/GrantsPageDataProvider';
import { approvalsFigureModel } from './approvalsCard';
import { approvalsFace, deadlinesCalendarModel, deadlinesFace } from './faceModels';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };

function app(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  return {
    id,
    status: 'in_progress',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  } as EnrichedApplicationRow;
}

function milestone(id: string, fields: Partial<GrantApplicationMilestone>) {
  return {
    id,
    title: `Milestone ${id}`,
    status: 'pending',
    ...fields,
  } as GrantApplicationMilestone;
}

function reads(overrides: Partial<GrantsPageReads> = {}): GrantsPageReads {
  return { applications: READY, roster: READY, milestones: READY, library: READY, ...overrides };
}

const pipeline = [
  app('a', { reminder_date: '2026-11-22' }),
  app('b', {
    status: 'saved',
    grant_opportunity: { title: 'Grant b', funder_name: 'Funder b', deadline: '2026-11-15' },
  }),
  app('c', { status: 'submitted', reminder_date: '2026-11-12' }),
  app('d'),
  app('e', { status: 'saved', reminder_date: '2026-10-01' }),
  app('f', { status: 'awarded', reminder_date: '2026-11-11' }),
];

describe('deadlinesFace', () => {
  const face = (applications: EnrichedApplicationRow[], size: '1x1' | 'wide' | 'tall' | 'large') =>
    deadlinesFace({ applications, milestones: [], reads: reads() }, size, NOW);

  it('waits for the applications read, and says when it failed', () => {
    const loading = reads({ applications: { state: 'loading', error: null } });
    const failed = reads({ applications: { state: 'failed', error: 'down' } });
    expect(deadlinesFace({ applications: [], milestones: [], reads: loading }, '1x1', NOW)).toEqual(
      {
        state: 'loading',
      },
    );
    expect(deadlinesFace({ applications: [], milestones: [], reads: failed }, '1x1', NOW)).toEqual({
      state: 'failed',
      sentence: 'Could not load your applications.',
    });
  });

  it('says what is missing instead of showing a number it does not hold', () => {
    expect(face([], '1x1')).toEqual({ state: 'empty', sentence: 'No open applications yet.' });
    expect(face([pipeline[2], pipeline[5]], '1x1')).toEqual({
      state: 'empty',
      sentence: 'No open applications yet.',
    });
    expect(face([pipeline[3]], '1x1')).toEqual({
      state: 'empty',
      sentence: 'No open application has a deadline on record.',
    });
    expect(face([pipeline[3], pipeline[4]], '1x1')).toEqual({
      state: 'empty',
      sentence: 'No deadline ahead on any open application.',
    });
  });

  it('leads with days to the nearest deadline, leaving out submitted, decided and closed', () => {
    expect(face(pipeline, '1x1')).toEqual({
      state: 'ready',
      figure: { value: 5, unit: 'days' },
      line: 'Grant b is due next.',
      needsPerson: false,
      rows: [],
      hiddenCount: 1,
      note: null,
      milestones: [],
      milestonesNote: null,
    });
  });

  it('names more of the list as the card grows, and the undated ones once', () => {
    const wide = face(pipeline, 'wide');
    const tall = face(pipeline, 'tall');
    expect(wide.state === 'ready' && wide.rows).toEqual([
      {
        applicationId: 'b',
        title: 'Grant b',
        funder: 'Funder b',
        label: '5 days left',
        late: false,
      },
      {
        applicationId: 'a',
        title: 'Grant a',
        funder: 'Funder a',
        label: '12 days left',
        late: false,
      },
    ]);
    expect(wide.state === 'ready' && [wide.hiddenCount, wide.note]).toEqual([0, null]);
    expect(tall.state === 'ready' && tall.note).toBe(
      '1 open application has no deadline on record.',
    );
  });

  it('flags a late application first, and counts the ones the face cannot name', () => {
    const many = [
      app('late', { reminder_date: '2026-11-07' }),
      app('today', { reminder_date: '2026-11-10' }),
      ...['p', 'q', 'r', 's', 't'].map((id, index) =>
        app(id, { reminder_date: `2026-12-0${index + 1}` }),
      ),
    ];
    const large = face(many, 'large');
    expect(large).toMatchObject({
      state: 'ready',
      figure: { value: 3, unit: 'days late' },
      line: 'Grant late is past its date.',
      needsPerson: true,
      hiddenCount: 2,
    });
    expect(large.state === 'ready' && large.rows.map((row) => row.label)).toEqual([
      '3 days overdue',
      'Due today',
      '21 days left',
      '22 days left',
      '23 days left',
    ]);
    expect(face([many[1]], '1x1')).toMatchObject({
      figure: { value: 0, unit: 'days' },
      line: 'Grant today is due today.',
    });
  });

  it('adds open milestones on live grants at the large size, nearest first', () => {
    const applications = [
      app('a', { reminder_date: '2026-11-22' }),
      app('x', { status: 'declined' }),
    ];
    const milestones = [
      milestone('m1', { application_id: 'a', due_date: '2026-11-20' }),
      milestone('m2', { application_id: 'a', due_date: '2026-11-08', status: 'in_progress' }),
      milestone('m3', { application_id: 'a', due_date: '2026-11-12', status: 'done' }),
      milestone('m4', { application_id: 'a', due_date: null }),
      milestone('m5', { application_id: 'x', due_date: '2026-11-11' }),
      milestone('m6', { application_id: 'gone', due_date: '2026-11-11' }),
      milestone('m7', { application_id: 'a', due_date: '2026-11-30' }),
      milestone('m8', { application_id: 'a', due_date: '2026-12-30' }),
    ];
    const large = deadlinesFace({ applications, milestones, reads: reads() }, 'large', NOW);
    expect(large.state === 'ready' && large.milestones).toEqual([
      {
        id: 'm2',
        applicationId: 'a',
        title: 'Milestone m2',
        applicationTitle: 'Grant a',
        label: '2 days overdue',
        late: true,
      },
      {
        id: 'm1',
        applicationId: 'a',
        title: 'Milestone m1',
        applicationTitle: 'Grant a',
        label: '10 days left',
        late: false,
      },
      {
        id: 'm7',
        applicationId: 'a',
        title: 'Milestone m7',
        applicationTitle: 'Grant a',
        label: '20 days left',
        late: false,
      },
    ]);
    const tall = deadlinesFace({ applications, milestones, reads: reads() }, 'tall', NOW);
    expect(tall.state === 'ready' && tall.milestones).toEqual([]);
    const failed = reads({ milestones: { state: 'failed', error: 'down' } });
    const withoutMilestones = deadlinesFace(
      { applications, milestones: [], reads: failed },
      'large',
      NOW,
    );
    expect(withoutMilestones).toMatchObject({
      milestones: [],
      milestonesNote: 'Milestones could not load.',
    });
  });
});

describe('approvalsFace', () => {
  const waiting = [
    app('new', { phil_drafted_at: '2026-11-09T10:00:00Z' }),
    app('old', { phil_drafted_at: '2026-11-01T10:00:00Z' }),
    app('signed', { phil_drafted_at: '2026-11-02T10:00:00Z', approved_at: '2026-11-03T10:00:00Z' }),
    app('blank', { phil_drafted_at: '' }),
    app('human'),
  ];
  const face = (applications: EnrichedApplicationRow[], canSignOff: boolean) =>
    approvalsFace({ applications, reads: reads(), viewer: { canSignOff } });

  it('waits for the applications read, and says when it failed', () => {
    const viewer = { canSignOff: true };
    const loading = reads({ applications: { state: 'loading', error: null } });
    const failed = reads({ applications: { state: 'failed', error: 'down' } });
    expect(approvalsFace({ applications: [], reads: loading, viewer })).toEqual({
      state: 'loading',
    });
    expect(approvalsFace({ applications: [], reads: failed, viewer })).toEqual({
      state: 'failed',
      sentence: 'Could not load your applications.',
    });
  });

  it('counts Phil drafts nobody has signed off, as the Approvals list does', () => {
    expect(face(waiting, true)).toEqual({
      state: 'ready',
      figure: { value: 2, unit: 'drafts' },
      line: 'Grant old has waited longest.',
      needsPerson: true,
      viewOnly: false,
    });
    expect(face(waiting.slice(0, 1), true)).toMatchObject({
      figure: { value: 1, unit: 'draft' },
      line: 'Grant new is ready to review.',
    });
  });

  it('shows zero as a real answer', () => {
    expect(face(waiting.slice(2), true)).toEqual({
      state: 'ready',
      figure: { value: 0, unit: 'drafts' },
      line: 'Nothing is waiting for sign-off.',
      needsPerson: false,
      viewOnly: false,
    });
  });

  it('reads as view-only for anyone who cannot sign off, and names who can', () => {
    expect(face(waiting, false)).toEqual({
      state: 'ready',
      figure: { value: 2, unit: 'drafts' },
      line: 'Leadership signs these off. You can read them.',
      needsPerson: false,
      viewOnly: true,
    });
    expect(face(waiting.slice(0, 1), false)).toMatchObject({
      line: 'Leadership signs this off. You can read it.',
    });
  });
});

describe('deadlinesCalendarModel and approvalsFigureModel', () => {
  const fullView: StencilView = { size: cardSize(2, 2), sizeClass: 'large', visibility: 'full' };
  const summaryView: StencilView = { ...fullView, visibility: 'summary' };

  it('builds a 7-day week strip and combined entries, omitting entries at summary', () => {
    const applications = [
      app('a', { reminder_date: '2026-11-12' }),
      app('b', { reminder_date: '2026-11-15' }),
    ];
    const milestones = [milestone('m1', { application_id: 'a', due_date: '2026-11-12' })];
    const full = deadlinesCalendarModel(
      { applications, milestones, reads: reads() },
      fullView,
      NOW,
    );
    expect(full.week).toHaveLength(7);
    expect(full.week[0]).toMatchObject({ date: '2026-11-10', day: 10, count: 0, today: true });
    expect(full.week[2]).toMatchObject({ date: '2026-11-12', day: 12, count: 2 });
    expect(full.week[5]).toMatchObject({ date: '2026-11-15', day: 15, count: 1 });
    expect(full.entries.map((entry) => [entry.id, entry.title, entry.when])).toEqual([
      ['a', 'Grant a', '2 days left'],
      ['ms-m1', 'Milestone m1', '2 days left'],
      ['b', 'Grant b', '5 days left'],
    ]);

    const summary = deadlinesCalendarModel(
      { applications, milestones, reads: reads() },
      summaryView,
      NOW,
    );
    expect(summary.week[2].count).toBe(2);
    expect(summary.entries).toEqual([]);
  });

  it('redacts application titles from approvalsFigureModel at summary visibility', () => {
    const waiting = [app('secret', { phil_drafted_at: '2026-11-01T10:00:00Z' })];
    const view1x1: StencilView = { size: cardSize(1, 1), sizeClass: '1x1', visibility: 'full' };
    expect(
      approvalsFigureModel(
        { applications: waiting, reads: reads(), viewer: { canSignOff: true } },
        view1x1,
      ),
    ).toEqual({
      value: { display: '1', unit: 'draft', zero: false },
      status: { label: 'Ready for your review', tone: 'warn' },
      line: 'Grant secret is ready to review.',
    });
    expect(
      approvalsFigureModel(
        { applications: waiting, reads: reads(), viewer: { canSignOff: true } },
        { ...view1x1, visibility: 'summary' },
      ),
    ).toEqual({
      value: { display: '1', unit: 'draft', zero: false },
      status: { label: 'Ready for your review', tone: 'warn' },
      line: '1 draft is ready to review.',
    });
  });
});
