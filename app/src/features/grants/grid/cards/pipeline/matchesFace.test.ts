import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { cardSize } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import * as views from '../../../workspace-v2/portfolio/applicationsLensViews';
import type { GrantsRead } from '../../data/GrantsPageDataProvider';
import { MATCHES_NOT_HELD, matchesActionsModel, matchesFace } from './matchesFace';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };
const EVERY = { applications: READY, roster: READY, milestones: READY, library: READY };
const reads = (applications: GrantsRead = READY) => ({ ...EVERY, applications });
const app = (id: string, fields: Partial<EnrichedApplicationRow> = {}) =>
  ({
    id,
    status: 'saved',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  }) as EnrichedApplicationRow;
type Size = '1x1' | 'wide' | 'tall' | 'large';
const face = (applications: EnrichedApplicationRow[], size: Size) =>
  matchesFace({ applications, reads: reads() }, size, NOW);

const later = { title: 'Grant later', funder_name: 'Funder later', deadline: '2026-11-30' };
const SAVED = [
  app('later', { grant_opportunity: later, match_reasons: ['', 'Serves youth in LA County'] }),
  app('soon', { status: 'discovered', reminder_date: '2026-11-15' }),
  app('closed', { reminder_date: '2026-10-11' }),
  app('undated'),
  app('writing', { status: 'in_progress', reminder_date: '2026-11-12' }),
];

describe('matchesFace', () => {
  it('counts exactly what its pop-up lists: the lens on its matches view', () => {
    expect(
      views.applicationsInLens(SAVED, views.APPLICATIONS_LENS_VIEWS.matches, NOW),
    ).toHaveLength(4);
    expect(face(SAVED, '1x1')).toEqual({
      state: 'ready',
      figure: { value: 4, unit: 'matches' },
      line: 'Grant soon is due first, in 5 days.',
      rows: [],
      more: null,
      note: null,
    });
  });

  it('names the matches still ahead as it grows, and says what it does not record', () => {
    const wide = face(SAVED, 'wide');
    expect(
      wide.state === 'ready' && wide.rows.map((row) => [row.title, row.meta, row.when]),
    ).toEqual([
      ['Grant soon', 'Funder soon', '5 days left'],
      ['Grant later', 'Serves youth in LA County', '20 days left'],
    ]);
    expect(wide).toMatchObject({ more: '2 more in the full list.', note: null });
    expect(face(SAVED, 'tall')).toMatchObject({ more: '2 more in the full list.' });
    expect(face(SAVED, 'large')).toMatchObject({ note: MATCHES_NOT_HELD });
  });

  it('says when no saved match has a date ahead, and when none is saved', () => {
    expect(face([SAVED[2], SAVED[3]], 'wide')).toMatchObject({
      figure: { value: 2, unit: 'matches' },
      line: 'No saved match has a deadline ahead.',
      more: null,
    });
    const today = face([app('today', { reminder_date: '2026-11-10' })], '1x1');
    expect(today).toMatchObject({
      figure: { value: 1, unit: 'match' },
      line: 'Grant today is due today.',
    });
    expect(face([SAVED[4]], '1x1')).toEqual({ state: 'empty', sentence: 'No saved matches yet.' });
  });

  it('builds matchesActionsModel with items at full visibility and redacted items at summary', () => {
    const fullView: StencilView = {
      size: cardSize(1, 1),
      sizeClass: '1x1',
      visibility: 'full',
    };
    const full = matchesActionsModel({ applications: SAVED, reads: reads() }, fullView, NOW);
    expect(full.total).toBe(4);
    expect(full.unit).toBe('matches');
    expect(full.items.map((item) => [item.id, item.title, item.status?.tone])).toEqual([
      ['soon', 'Grant soon', 'warn'],
      ['later', 'Grant later', 'quiet'],
    ]);

    const summary = matchesActionsModel(
      { applications: SAVED, reads: reads() },
      { ...fullView, visibility: 'summary' },
      NOW,
    );
    expect(summary).toEqual({
      total: 4,
      unit: 'matches',
      items: [],
      zeroLine: 'No saved matches right now.',
    });
  });
});
