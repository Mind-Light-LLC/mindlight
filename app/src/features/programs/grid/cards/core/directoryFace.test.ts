import { describe, expect, it } from 'vitest';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { directoryFace, directoryRosterModel } from './directoryFace';

const PANTRY = {
  programId: 'prog-pantry',
  name: 'Community Food Pantry',
  status: 'Active',
  lead: 'Ana Ruiz',
  onMap: true,
};
const MENTORS = {
  programId: 'prog-mentors',
  name: 'Youth Mentoring',
  status: 'Active',
  lead: null,
  onMap: false,
};

describe('directoryFace', () => {
  it('waits on programs, says when they could not load, and says when there are none', () => {
    const base = programsPageFixture();
    const programsRead = (read: ReturnType<typeof readOf>) => ({
      ...base,
      reads: { ...base.reads, programs: read },
    });
    expect(directoryFace(programsRead(readOf(true, null)), 'large')).toEqual({ state: 'loading' });
    expect(directoryFace(programsRead(readOf(false, 'Network down')), 'wide')).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(directoryFace({ ...base, programs: [] }, 'wide')).toEqual({
      state: 'empty',
      sentence: 'No programs yet.',
    });
  });

  it('counts the programs by status at 1x1, with no list', () => {
    expect(directoryFace(programsPageFixture(), '1x1')).toEqual({
      state: 'ready',
      figure: { value: 4, unit: 'programs' },
      line: '2 active, 1 planning and 1 paused.',
      needsPerson: false,
      rows: [],
      hiddenCount: 0,
    });
  });

  it('names active programs first as it grows, and counts the ones it leaves out', () => {
    expect(directoryFace(programsPageFixture(), 'wide')).toMatchObject({
      rows: [PANTRY, MENTORS],
      hiddenCount: 2,
    });
    expect(directoryFace(programsPageFixture(), 'large')).toMatchObject({
      rows: [
        PANTRY,
        MENTORS,
        { name: 'Housing Navigation', status: 'Planning', lead: 'Housing Coordinator' },
        // Its lead has left the team, so no name is shown.
        { name: 'Summer Reading', status: 'Paused', lead: null, onMap: false },
      ],
      hiddenCount: 0,
    });
  });

  it('shows no lead and no map pin before the team and the map arrive, and nothing else moves', () => {
    const page = programsPageFixture({ roster: [], mappedProgramIds: new Set() });
    const face = directoryFace(page, 'tall');
    expect(face).toMatchObject({
      figure: { value: 4 },
      line: '2 active, 1 planning and 1 paused.',
    });
    expect(face.state === 'ready' && face.rows.map(({ lead, onMap }) => [lead, onMap])).toEqual([
      [null, false],
      [null, false],
      [null, false],
      [null, false],
    ]);
  });

  it('puts other statuses after the known ones and a missing status last', () => {
    const page = programsPageFixture({
      programs: [
        { id: 'a', name: 'Alpha', status: 'on_hold' },
        { id: 'b', name: 'Beta', status: null },
        { id: 'c', name: 'Gamma', status: ' Active ' },
      ],
    });
    const face = directoryFace(page, 'large');
    expect(face).toMatchObject({
      figure: { value: 3, unit: 'programs' },
      line: '1 active, 1 on hold and 1 with no status.',
      rows: [
        { name: 'Gamma', status: 'Active' },
        { name: 'Alpha', status: 'On hold' },
        { name: 'Beta', status: null },
      ],
    });
  });

  it('reads one program as a program', () => {
    const page = programsPageFixture({ programs: [{ id: 'a', name: 'Alpha', status: 'active' }] });
    expect(directoryFace(page, 'wide')).toMatchObject({
      figure: { value: 1, unit: 'program' },
      line: '1 active.',
      hiddenCount: 0,
    });
  });
});

describe('directoryRosterModel', () => {
  it('builds organization roster members, status counts, and redacts members at summary', () => {
    const full = directoryRosterModel(programsPageFixture(), { visibility: 'full' });
    expect(full.total).toBe(4);
    expect(full.unit).toBe('programs');
    expect(full.byStatus).toEqual([
      { label: 'active', tone: 'ok', count: 2 },
      { label: 'planning', tone: 'quiet', count: 1 },
      { label: 'paused', tone: 'warn', count: 1 },
    ]);
    expect(full.members).toHaveLength(4);
    expect(full.members[0]).toEqual({
      id: 'prog-pantry',
      title: 'Community Food Pantry',
      kind: 'organization',
      detail: '61% budget used, led by Ana Ruiz, on the map',
      status: { label: 'Active', tone: 'ok' },
    });

    const summary = directoryRosterModel(programsPageFixture(), { visibility: 'summary' });
    expect(summary.total).toBe(4);
    expect(summary.members).toEqual([]);
    expect(summary.byStatus).toEqual(full.byStatus);

    const empty = directoryRosterModel(programsPageFixture({ programs: [] }), {
      visibility: 'full',
    });
    expect(empty.total).toBe(0);
    expect(empty.members).toEqual([]);
  });
});
