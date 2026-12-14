import { describe, expect, it } from 'vitest';
import { deadlinesFace } from '../../grid/cards/deadlines/faceModels';
import type { GrantsPageReads, GrantsRead } from '../../grid/data/GrantsPageDataProvider';
import type { EnrichedApplicationRow } from './applicationDisplay';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
  hasDeadlineToMeet,
  withDeadlineFilter,
} from './applicationsLensViews';

const NOW = new Date('2026-06-22T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };
const READS: GrantsPageReads = {
  applications: READY,
  roster: READY,
  milestones: READY,
  library: READY,
};

/** A row titled by its notes ("Funder <id>"), in progress and due 2026-07-01 unless told. */
function app(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  const row = { id, status: 'in_progress', notes: `Funder ${id}`, reminder_date: '2026-07-01' };
  return { ...row, ...fields } as EnrichedApplicationRow;
}

// Days from NOW in brackets.
const PORTFOLIO = [
  app('overdue', { reminder_date: '2026-06-10' }), // [-12] started and late: still owed
  app('next', { reminder_date: '2026-06-25' }), // [3]
  app('far', { reminder_date: '2026-08-15' }), // [54]
  app('sent', { status: 'submitted', reminder_date: '2026-06-30' }), // [8] owes nothing
  app('undated', { reminder_date: null }),
  app('closed', { status: 'saved', reminder_date: '2026-05-01' }), // [-52] closed, never started
  app('saved', { status: 'saved', reminder_date: '2026-07-20' }), // [28]
  app('won', { status: 'awarded', reminder_date: '2026-05-15' }), // [-38]
  app('lost', { status: 'declined' }), // [9]
  app('blank', { status: 'saved', notes: null, reminder_date: '2026-07-05' }), // [13] untitled
];

const ids = (rows: EnrichedApplicationRow[]) => rows.map((row) => row.id);
const inView = (view: keyof typeof APPLICATIONS_LENS_VIEWS, rows = PORTFOLIO) =>
  ids(applicationsInLens(rows, APPLICATIONS_LENS_VIEWS[view], NOW));

/** The Deadlines face's rows at its largest size, read from the face model itself. */
function deadlinesFaceIds(applications: EnrichedApplicationRow[]): string[] {
  const face = deadlinesFace({ applications, milestones: [], reads: READS }, 'large', NOW);
  if (face.state !== 'ready') throw new Error(`Deadlines face is ${face.state}`);
  expect(face.hiddenCount).toBe(0);
  return face.rows.map((row) => row.applicationId);
}

describe('applicationsInLens without filters (the first screen)', () => {
  it('leaves untitled placeholders off and lists nearest deadline first, undated last', () => {
    expect(ids(applicationsInLens(PORTFOLIO, null, NOW))).toEqual([
      'closed',
      'won',
      'overdue',
      'next',
      'sent',
      'lost',
      'saved',
      'far',
      'undated',
    ]);
  });

  it('shows placeholders when they are all there is, and keeps ties in the order given', () => {
    const blank = app('blank', { notes: null });
    expect(ids(applicationsInLens([blank], null, NOW))).toEqual(['blank']);
    const tied = [
      app('zeta', { reminder_date: '2026-07-10' }),
      app('alpha', { reminder_date: '2026-07-10' }),
    ];
    expect(ids(applicationsInLens(tied, null, NOW))).toEqual(['zeta', 'alpha']);
  });
});

describe('APPLICATIONS_LENS_VIEWS', () => {
  it('are whole filter states in the lens vocabulary', () => {
    const none = { searchQuery: '', assigneeFilter: 'all', statusFilter: 'all', sortBy: 'default' };
    expect(APPLICATIONS_LENS_VIEWS).toEqual({
      deadlines: { ...none, deadlineFilter: 'due', sortBy: 'deadline' },
      matches: { ...none, deadlineFilter: 'all', statusFilter: 'researching' },
      awards: { ...none, deadlineFilter: 'all', statusFilter: 'awarded' },
    });
  });

  it('Deadlines: open rows not yet submitted with a deadline still to meet, nearest first', () => {
    expect(inView('deadlines')).toEqual(['overdue', 'next', 'blank', 'saved', 'far']);
  });

  it('Deadlines lists exactly the rows the Deadlines face counts, in its order', () => {
    expect(inView('deadlines')).toEqual(deadlinesFaceIds(PORTFOLIO));
    const tied = [
      app('zeta', { reminder_date: '2026-07-10' }),
      app('alpha', { reminder_date: '2026-07-10' }),
    ];
    expect(inView('deadlines', tied)).toEqual(['alpha', 'zeta']);
    expect(inView('deadlines', tied)).toEqual(deadlinesFaceIds(tied));
  });

  it('Saved matches: every row still being researched, placeholders and closed windows included', () => {
    expect(inView('matches')).toEqual(['closed', 'blank', 'saved']);
  });

  it('Awards: awarded rows only', () => {
    expect(inView('awards')).toEqual(['won']);
  });
});

describe('hasDeadlineToMeet', () => {
  it('counts late work still owed, never a submitted, undated or closed one', () => {
    const due = PORTFOLIO.filter((row) => hasDeadlineToMeet(row, NOW));
    expect(ids(due)).toEqual(['overdue', 'next', 'far', 'saved', 'blank']);
    const submittedByDate = app('dated', {
      reminder_date: '2026-06-30',
      submitted_date: '2026-06-01',
    });
    expect(hasDeadlineToMeet(submittedByDate, NOW)).toBe(false);
  });
});

describe('withDeadlineFilter', () => {
  it('turns the deadline chip off or on and keeps every other filter', () => {
    const all = withDeadlineFilter(APPLICATIONS_LENS_VIEWS.deadlines, 'all');
    expect(all).toEqual({ ...APPLICATIONS_LENS_VIEWS.deadlines, deadlineFilter: 'all' });
    expect(withDeadlineFilter(all, 'due')).toEqual(APPLICATIONS_LENS_VIEWS.deadlines);
    expect(withDeadlineFilter(APPLICATIONS_LENS_VIEWS.deadlines, 'soon').deadlineFilter).toBe(
      'all',
    );
  });

  it('with the chip off, the Deadlines view lists every row nearest first, ties by title', () => {
    const all = withDeadlineFilter(APPLICATIONS_LENS_VIEWS.deadlines, 'all');
    expect(ids(applicationsInLens(PORTFOLIO, all, NOW))).toEqual([
      'closed',
      'won',
      'overdue',
      'next',
      'sent',
      'lost',
      'blank',
      'saved',
      'far',
      'undated',
    ]);
  });
});
