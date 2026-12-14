import { describe, expect, it } from 'vitest';
import { readOf, type ActiveEnrollmentCount } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import type { FaceSize } from '../faceModel';
import {
  ACTIVE_COUNT_MISSING,
  NO_CAPACITY,
  enrolledChartModel,
  enrolledFace,
} from './enrolledFace';

const SIZES: FaceSize[] = ['1x1', 'wide', 'tall', 'large'];
const ACTIVE: ActiveEnrollmentCount = {
  total: 31,
  byProgram: { 'prog-mentors': 18, 'prog-pantry': 18, 'prog-housing': 2 },
};
const people = (value: number) => ({ value, unit: value === 1 ? 'person' : 'people' });

function pageWith(activeEnrollment: ActiveEnrollmentCount | null) {
  return programsPageFixture({ activeEnrollment });
}

describe('enrolledFace', () => {
  it('waits on programs, says when they could not load, and says when there are none', () => {
    const base = programsPageFixture();
    const programsRead = (read: ReturnType<typeof readOf>) => ({
      ...base,
      reads: { ...base.reads, programs: read },
    });
    expect(enrolledFace(programsRead(readOf(true, null)), 'large')).toEqual({ state: 'loading' });
    expect(enrolledFace(programsRead(readOf(false, 'Network down')), 'large')).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(enrolledFace({ ...base, programs: [] }, 'large')).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so nobody is enrolled.',
    });
  });

  it.each(SIZES)(
    'says the active count is not available at %s, with no number in its place',
    (size) => {
      const page = programsPageFixture();
      const absent = {
        state: 'ready',
        figure: null,
        line: ACTIVE_COUNT_MISSING,
        needsPerson: false,
        rows: [],
        hiddenCount: 0,
      };
      expect(page.peopleServed?.active_people).toBe(57);
      expect(enrolledFace(page, size)).toEqual(absent);
      expect(enrolledFace({ programs: page.programs, reads: page.reads }, size)).toEqual(absent);
    },
  );

  it('reads a count that is not a count as absent, never as a number', () => {
    const broken = [
      { total: -1, byProgram: {} },
      { total: 2.5, byProgram: {} },
      { total: 3, byProgram: { 'prog-pantry': Number.NaN } },
      { total: 3, byProgram: null },
    ] as ActiveEnrollmentCount[];
    for (const active of broken) {
      expect(enrolledFace(pageWith(active), 'large')).toMatchObject({
        figure: null,
        line: ACTIVE_COUNT_MISSING,
        rows: [],
      });
    }
  });

  it('shows people active right now at 1x1 and says capacity is not recorded', () => {
    expect(enrolledFace(pageWith(ACTIVE), '1x1')).toEqual({
      state: 'ready',
      figure: people(31),
      line: NO_CAPACITY,
      needsPerson: false,
      rows: [],
      hiddenCount: 0,
    });
  });

  it('names programs most active first as it grows, and counts the ones it leaves out', () => {
    expect(enrolledFace(pageWith(ACTIVE), 'wide')).toMatchObject({
      rows: [
        { programId: 'prog-pantry', name: 'Community Food Pantry', figure: people(18) },
        { programId: 'prog-mentors', name: 'Youth Mentoring', figure: people(18) },
      ],
      hiddenCount: 2,
    });
    // A program the count leaves out has nobody active, which is a real zero.
    expect(enrolledFace(pageWith(ACTIVE), 'large')).toMatchObject({
      rows: [
        { name: 'Community Food Pantry', figure: people(18) },
        { name: 'Youth Mentoring', figure: people(18) },
        { name: 'Housing Navigation', figure: people(2) },
        { name: 'Summer Reading', figure: people(0) },
      ],
      hiddenCount: 0,
    });
  });

  it('counts one person as a person, and nobody active as zero people', () => {
    const one = enrolledFace(pageWith({ total: 1, byProgram: { 'prog-pantry': 1 } }), 'tall');
    expect(one).toMatchObject({ figure: people(1), hiddenCount: 0 });
    expect(one.state === 'ready' && one.rows.map((row) => row.figure)).toEqual([
      people(1),
      people(0),
      people(0),
      people(0),
    ]);
    const none = enrolledFace(pageWith({ total: 0, byProgram: {} }), '1x1');
    expect(none).toMatchObject({ state: 'ready', figure: people(0), line: NO_CAPACITY });
  });
});

describe('enrolledChartModel', () => {
  it('handles missing count, meters with capacity, and redacts names at summary', () => {
    const missing = enrolledChartModel(programsPageFixture(), { visibility: 'full' });
    expect(missing.headline).toEqual({ display: 'Count pending' });
    expect(missing.line).toBeUndefined();
    expect(missing.zeroLine).toBe(ACTIVE_COUNT_MISSING);
    expect(missing.plot).toEqual({ variant: 'meters', rows: [] });

    const withCap = programsPageFixture({
      programs: programsPageFixture().programs.map((p) =>
        p.id === 'prog-pantry' ? { ...p, workspace_config: { capacity: 18 } } : p,
      ),
      activeEnrollment: ACTIVE,
    });
    const full = enrolledChartModel(withCap, { visibility: 'full' });
    expect(full.headline).toEqual({ display: '31', unit: 'people', zero: false });
    expect(full.status).toEqual({ label: 'Community Food Pantry is full', tone: 'warn' });
    expect(full.plot.variant).toBe('meters');
    if (full.plot.variant === 'meters') {
      expect(full.plot.rows).toHaveLength(4);
      expect(full.plot.rows[0]).toEqual({
        id: 'prog-pantry',
        label: 'Community Food Pantry',
        display: 'At capacity',
        value: 18,
        max: 18,
      });
    }

    const summary = enrolledChartModel(withCap, { visibility: 'summary' });
    expect(summary.status).toEqual({ label: '1 at capacity', tone: 'warn' });
    expect(summary.plot).toEqual({ variant: 'meters', rows: [] });
    expect(summary.zeroLine).toBe('Totals only.');
  });
});
