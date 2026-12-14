import { describe, expect, it } from 'vitest';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import {
  EVERY_PROGRAM_LED,
  TEAM_ROSTER_MISSING,
  openingsFace,
  openingsFigureModel,
} from './openingsFace';

describe('openingsFace', () => {
  it('waits on programs, says when they could not load, and says when there are none', () => {
    const base = programsPageFixture();
    const withRead = (read: ReturnType<typeof readOf>) => ({
      ...base,
      reads: { ...base.reads, programs: read },
    });
    expect(openingsFace(withRead(readOf(true, null)))).toEqual({ state: 'loading' });
    expect(openingsFace(withRead(readOf(false, 'Network down')))).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(openingsFace({ ...base, programs: [] })).toEqual({
      state: 'empty',
      sentence: 'No programs yet.',
    });
  });

  it('claims nothing from an empty team list, showing no figure until the team arrives', () => {
    const page = programsPageFixture({ roster: [] });
    expect(openingsFace(page, 'large')).toEqual({
      state: 'ready',
      figure: null,
      line: TEAM_ROSTER_MISSING,
      needsPerson: false,
      rows: [],
      hiddenCount: 0,
    });
  });

  it('counts programs with no lead or a departed lead on the team, and names them as it grows', () => {
    expect(openingsFace(programsPageFixture(), '1x1')).toEqual({
      state: 'ready',
      figure: { value: 2, unit: 'programs' },
      line: 'Out of 4 programs. Open roles are not recorded.',
      needsPerson: true,
      rows: [],
      hiddenCount: 0,
    });

    expect(openingsFace(programsPageFixture(), 'wide')).toMatchObject({
      figure: { value: 2, unit: 'programs' },
      rows: [
        { programId: 'prog-mentors', name: 'Youth Mentoring', status: 'Active' },
        { programId: 'prog-reading', name: 'Summer Reading', status: 'Paused' },
      ],
      hiddenCount: 0,
    });
  });

  it('reads as empty when every program names a current team member as lead', () => {
    const base = programsPageFixture();
    const allLed = base.programs.map((program) => ({
      ...program,
      lead_team_member_id: 'team-ana',
    }));
    expect(openingsFace({ ...base, programs: allLed })).toEqual({
      state: 'empty',
      sentence: EVERY_PROGRAM_LED,
    });
  });

  it('handles a single unled program and an all-unled portfolio with accurate singular and plural copy', () => {
    const base = programsPageFixture();
    expect(
      openingsFace({
        ...base,
        programs: [
          { id: 'solo', name: 'Solo Pantry', status: 'active', lead_team_member_id: null },
        ],
      }),
    ).toMatchObject({
      state: 'ready',
      figure: { value: 1, unit: 'program' },
      line: 'No lead on the team. Open roles are not recorded.',
    });

    const noneLed = base.programs.map((program) => ({
      ...program,
      lead_team_member_id: null,
    }));
    expect(openingsFace({ ...base, programs: noneLed }, 'wide')).toMatchObject({
      state: 'ready',
      figure: { value: 4, unit: 'programs' },
      line: 'All 4 programs. Open roles are not recorded.',
      hiddenCount: 2,
    });
  });
});

describe('openingsFigureModel', () => {
  it('builds a FigureModel for unled programs and falls back to Team loading when roster is empty', () => {
    expect(openingsFigureModel(programsPageFixture())).toEqual({
      value: { display: '2', unit: 'programs', zero: false },
      status: { label: 'Assign a lead', tone: 'warn' },
      line: 'Out of 4 programs. Open roles are not recorded.',
    });
    expect(openingsFigureModel(programsPageFixture({ roster: [] }))).toEqual({
      value: { display: 'Team loading' },
      status: { label: 'Team pending', tone: 'quiet' },
      line: TEAM_ROSTER_MISSING,
    });
  });
});
