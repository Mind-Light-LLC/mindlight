import { describe, expect, it } from 'vitest';
import { readOf, type ProgramsReadState } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import type { FaceSize } from '../faceModel';
import type { EnrollmentStatus, PeopleRoll, RollEnrollment } from './peopleRoll';
import {
  MAY_BE_INCOMPLETE,
  intakeActionsModel,
  intakeFace,
  waitlistFace,
  waitlistFigureModel,
  type StatusFaceInput,
} from './statusFace';

const page = programsPageFixture();
const at = (programId: string, status: EnrollmentStatus): RollEnrollment => ({ programId, status });
const people = (value: number) => ({ value, unit: value === 1 ? 'person' : 'people' });

function input(roll: PeopleRoll | null, state: ProgramsReadState = 'ready'): StatusFaceInput {
  return { programs: page.programs, reads: page.reads, people: { state, roll } };
}

/** Four people waiting in three of the page's programs, one more in a program it does not list. */
const WAITING: PeopleRoll = {
  capped: false,
  people: [
    [at('prog-mentors', 'waitlisted')],
    [at('prog-mentors', 'waitlisted'), at('prog-pantry', 'waitlisted')],
    [at('prog-pantry', 'waitlisted')],
    [at('prog-housing', 'waitlisted'), at('prog-pantry', 'active')],
    [at('prog-elsewhere', 'waitlisted')],
    [at('prog-reading', 'referred')],
  ],
};

describe('the people status faces', () => {
  it('wait on the programs, then on the people list, each with its own sentence', () => {
    const programs = (read: ReturnType<typeof readOf>) => ({
      ...input(WAITING),
      reads: { ...page.reads, programs: read },
    });
    expect(waitlistFace(programs(readOf(true, null)), '1x1')).toEqual({ state: 'loading' });
    expect(intakeFace(programs(readOf(false, 'down')), 'wide')).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(waitlistFace(input(null, 'loading'), '1x1')).toEqual({ state: 'loading' });
    expect(waitlistFace(input(null, 'failed'), '1x1')).toEqual({
      state: 'failed',
      sentence: 'Could not load who is waiting.',
    });
    expect(intakeFace(input(null, 'failed'), 'wide')).toEqual({
      state: 'failed',
      sentence: 'Could not load who needs placing.',
    });
  });

  it('say so in one sentence when there are no programs, or nobody on a complete list', () => {
    const none = { ...input(WAITING), programs: [] };
    expect(waitlistFace(none, '1x1')).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so nobody is waiting.',
    });
    expect(intakeFace(none, 'wide')).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so there is nobody to place.',
    });
    const nobody: PeopleRoll = { capped: false, people: [[at('prog-pantry', 'active')], []] };
    expect(waitlistFace(input(nobody), '1x1')).toEqual({
      state: 'empty',
      sentence: 'Nobody is waiting for a place.',
    });
  });

  it('count each person waiting once, only in the programs the page lists', () => {
    expect(waitlistFace(input(WAITING), '1x1')).toEqual({
      state: 'ready',
      figure: people(4),
      line: 'Waiting for a place in 3 programs.',
      rows: [],
      hiddenCount: 0,
    });
    const one: PeopleRoll = { capped: false, people: [[at('prog-housing', 'waitlisted')]] };
    expect(waitlistFace(input(one), '1x1')).toMatchObject({
      figure: people(1),
      line: 'Waiting for a place in Housing Navigation.',
    });
  });

  it.each<[FaceSize, string[], number]>([
    ['1x1', [], 0],
    ['wide', ['Community Food Pantry', 'Youth Mentoring'], 1],
    ['tall', ['Community Food Pantry', 'Youth Mentoring', 'Housing Navigation'], 0],
    ['large', ['Community Food Pantry', 'Youth Mentoring', 'Housing Navigation'], 0],
  ])('names programs, most waiting first, at %s', (size, names, hiddenCount) => {
    const face = waitlistFace(input(WAITING), size);
    if (face.state !== 'ready') throw new Error('the face should be ready');
    expect(face.rows.map((row) => row.name)).toEqual(names);
    expect(face.rows.map((row) => row.figure)).toEqual(
      [people(2), people(2), people(1)].slice(0, names.length),
    );
    expect(face.hiddenCount).toBe(hiddenCount);
  });

  it('says a count from a capped list may be incomplete, even when it counts nobody', () => {
    expect(waitlistFace(input({ ...WAITING, capped: true }), '1x1')).toMatchObject({
      figure: people(4),
      line: MAY_BE_INCOMPLETE,
    });
    expect(MAY_BE_INCOMPLETE).toBe(
      'Counted from the 500 people added most recently, so it may be incomplete.',
    );
    const capped: PeopleRoll = { capped: true, people: [[at('prog-pantry', 'active')]] };
    expect(intakeFace(input(capped), 'wide')).toEqual({
      state: 'ready',
      figure: people(0),
      line: MAY_BE_INCOMPLETE,
      rows: [],
      hiddenCount: 0,
    });
  });

  it('places only people referred to a program, and never counts a field report', () => {
    expect(intakeFace(input(WAITING), 'wide')).toEqual({
      state: 'ready',
      figure: people(1),
      line: 'Referred to Summer Reading and not placed yet.',
      rows: [{ programId: 'prog-reading', name: 'Summer Reading', figure: people(1) }],
      hiddenCount: 0,
    });
    // Two field reports wait for review on this page; they are outcomes, not sign-ups.
    expect(page.fieldReports.count).toBe(2);
    const noReferrals = {
      ...page,
      people: { state: 'ready' as const, roll: { ...WAITING, people: [] } },
    };
    expect(intakeFace(noReferrals, 'wide')).toEqual({
      state: 'empty',
      sentence: 'No sign-ups are waiting to be placed.',
    });
  });
});

describe('waitlistFigureModel and intakeActionsModel', () => {
  it('redacts single program name at summary and preserves capped-list honesty', () => {
    const singleWait: PeopleRoll = { capped: false, people: [[at('prog-housing', 'waitlisted')]] };
    expect(waitlistFigureModel(input(singleWait), { visibility: 'full' })).toEqual({
      value: { display: '1', unit: 'person', zero: false },
      status: undefined,
      line: 'Waiting for a place in Housing Navigation.',
    });
    expect(waitlistFigureModel(input(singleWait), { visibility: 'summary' })).toEqual({
      value: { display: '1', unit: 'person', zero: false },
      status: undefined,
      line: 'Waiting for a place in 1 program.',
    });
    expect(
      waitlistFigureModel(input({ ...singleWait, capped: true }), { visibility: 'full' }),
    ).toEqual({
      value: { display: '1', unit: 'person', zero: false },
      status: { label: 'May be incomplete', tone: 'warn' },
      line: MAY_BE_INCOMPLETE,
    });
  });

  it('builds per-program referral actions without person names, honors capped zeroLine, and empties items at summary', () => {
    const roll: PeopleRoll = {
      capped: true,
      people: [[at('prog-pantry', 'referred')], [at('prog-reading', 'referred')]],
    };
    const full = intakeActionsModel(input(roll), { visibility: 'full' });
    expect(full.total).toBe(2);
    expect(full.zeroLine).toBe(MAY_BE_INCOMPLETE);
    expect(full.items).toEqual([
      {
        id: 'prog-pantry',
        title: 'Community Food Pantry',
        detail: 'From recent 500 people',
        status: { label: '1 person', tone: 'warn' },
      },
      {
        id: 'prog-reading',
        title: 'Summer Reading',
        detail: 'From recent 500 people',
        status: { label: '1 person', tone: 'warn' },
      },
    ]);
    const summary = intakeActionsModel(input(roll), { visibility: 'summary' });
    expect(summary.total).toBe(2);
    expect(summary.items).toEqual([]);
  });
});
