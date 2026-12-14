import { describe, expect, it } from 'vitest';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STORIES_PER_PROGRAM_NOTE, storiesChecklistModel, storiesFace } from './storiesFace';

describe('storiesFace', () => {
  it('waits on programs, reports failure, and reads empty when there are no programs', () => {
    const base = programsPageFixture();
    expect(
      storiesFace({ ...base, reads: { ...base.reads, programs: readOf(true, null) } }),
    ).toEqual({ state: 'loading' });
    expect(
      storiesFace({ ...base, reads: { ...base.reads, programs: readOf(false, 'Down') } }),
    ).toEqual({ state: 'failed', sentence: 'Could not load your programs.' });
    expect(storiesFace({ ...base, programs: [] })).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so there are no program stories to write.',
    });
  });

  it('shows no invented org-wide figure, strips synthetic markers, and summarizes each program as it grows', () => {
    const base = programsPageFixture({
      programs: [
        {
          id: 'p1',
          name: 'Community Food Pantry',
          status: 'active',
          public_blurb: 'Weekly groceries for 150 families.',
          description: 'Internal notes.',
        },
        {
          id: 'p2',
          name: 'Youth Mentoring',
          status: 'active',
          public_blurb: null,
          description: '[Synthetic Profile] One-on-one mentoring.',
        },
        {
          id: 'p3',
          name: 'Summer Reading',
          status: 'paused',
          public_blurb: '[Synthetic Profile]',
          description: '   ',
        },
      ],
    });
    expect(storiesFace(base, '1x1')).toEqual({
      state: 'ready',
      figure: null,
      line: STORIES_PER_PROGRAM_NOTE,
      rows: [],
      hiddenCount: 0,
    });
    expect(storiesFace(base, 'wide')).toMatchObject({
      state: 'ready',
      figure: null,
      rows: [
        { programId: 'p1', name: 'Community Food Pantry', detail: 'Public blurb written' },
        { programId: 'p2', name: 'Youth Mentoring', detail: 'Description written' },
      ],
      hiddenCount: 1,
    });
    expect(storiesFace(base, 'large')).toMatchObject({
      rows: [
        { programId: 'p1', detail: 'Public blurb written' },
        { programId: 'p2', detail: 'Description written' },
        { programId: 'p3', detail: 'No summary yet' },
      ],
      hiddenCount: 0,
    });
  });
});

describe('storiesChecklistModel', () => {
  it('counts all programs without capping at 5 and hides items at summary', () => {
    const sevenPrograms = Array.from({ length: 7 }, (_, i) => ({
      id: `p-${i}`,
      name: `Program ${i}`,
      status: 'active',
      public_blurb: i < 2 ? 'Real blurb' : null,
      description: i === 2 ? 'Internal desc' : null,
    }));
    const base = programsPageFixture({ programs: sevenPrograms });
    const full = storiesChecklistModel(base, { visibility: 'full' });
    expect(full.done).toBe(3);
    expect(full.total).toBe(7);
    expect(full.items).toHaveLength(7);
    expect(full.items[0]).toMatchObject({
      id: 'p-0',
      state: 'done',
      status: { label: 'Public blurb', tone: 'ok' },
    });
    expect(full.items[2]).toMatchObject({
      id: 'p-2',
      state: 'done',
      status: { label: 'Description', tone: 'quiet' },
    });
    expect(full.items[3]).toMatchObject({
      id: 'p-3',
      state: 'todo',
      status: { label: 'Needs story', tone: 'warn' },
    });

    const summary = storiesChecklistModel(base, { visibility: 'summary' });
    expect(summary.done).toBe(3);
    expect(summary.total).toBe(7);
    expect(summary.items).toEqual([]);
  });
});
