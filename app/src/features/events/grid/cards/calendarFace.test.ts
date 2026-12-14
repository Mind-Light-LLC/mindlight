import { describe, expect, it, vi } from 'vitest';

// The calendar model also holds the tab's own read, which pulls in the data layer. The face
// uses only its pure folds, so the test keeps the network out.
vi.mock('@api', () => ({}));

import type { StencilView } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, SHOWCASE, ZINE_NIGHT } from '../data/eventsPageFixture';
import { calendarFace, calendarStencilModel, GRANTS_FAILED, GRANTS_LOADING } from './calendarFace';

const FULL_LARGE: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const SUMMARY_LARGE: StencilView = { ...FULL_LARGE, visibility: 'summary' };

const face = (overrides = {}, size: Parameters<typeof calendarFace>[1] = 'large') =>
  calendarFace(eventsPageFixture(overrides), size, FIXTURE_NOW);
const grantReads = (loading: boolean, error: string | null) => ({
  reads: { ...eventsPageFixture().reads, grantDates: readOf(loading, error) },
});

describe('calendarFace', () => {
  it('lists the month the tabs open on: events and grant deadlines, no finance dates', () => {
    const model = face();
    expect(model).toMatchObject({
      state: 'ready',
      month: 'December',
      year: 2026,
      figure: { value: 4, unit: 'dates in December' },
      hiddenCount: 0,
      grantNote: null,
    });
    if (model.state !== 'ready') throw new Error('expected ready');
    expect(model.rows.map((row) => [row.day, row.title, row.source, row.eventId])).toEqual([
      [1, 'Spring Apprentice Showcase and Benefit', 'Events', SHOWCASE],
      [12, 'Weingart Foundation due', 'Grants', null],
      [14, 'Portside Youth Zine and Literacy Night', 'Events', ZINE_NIGHT],
      [27, 'California Arts Council report due', 'Grants', null],
    ]);
    expect(model.markedDays).toContainEqual({ day: 12, kind: 'grant' });
  });

  it('lists fewer dates as it shrinks and counts what it leaves out', () => {
    expect(face({}, 'wide')).toMatchObject({ rows: { length: 3 }, hiddenCount: 1 });
    expect(face({}, '1x1')).toMatchObject({ rows: [], hiddenCount: 0, figure: { value: 4 } });
  });

  it('shows events alone and says why while grant deadlines are loading or failed', () => {
    expect(face(grantReads(true, null))).toMatchObject({
      figure: { value: 2 },
      grantNote: GRANTS_LOADING,
    });
    expect(face(grantReads(false, 'denied'))).toMatchObject({
      figure: { value: 2 },
      grantNote: GRANTS_FAILED,
    });
  });

  it('calls a month empty only when it could read the grant deadlines', () => {
    const none = {
      events: [],
      calendar: { ...eventsPageFixture().calendar, grantApplications: [] },
    };
    expect(face({ ...none, calendar: { ...none.calendar, grantMilestones: [] } })).toEqual({
      state: 'empty',
      sentence: 'No events or grant deadlines in November.',
    });
    expect(face({ ...none, ...grantReads(false, 'denied') })).toMatchObject({
      state: 'ready',
      figure: { value: 0, unit: 'dates in November' },
      grantNote: GRANTS_FAILED,
    });
  });

  it('waits on the events read', () => {
    const reads = { ...eventsPageFixture().reads, workspace: readOf(true, null) };
    expect(face({ reads })).toEqual({ state: 'loading' });
  });
});

describe('calendarStencilModel', () => {
  it('builds a 7-day strip starting at now, maps upcoming entries, and hides names at summary', () => {
    const nowThisWeek = new Date(2026, 10, 30, 9, 0);
    const data = eventsPageFixture();
    const full = calendarStencilModel(
      calendarFace(data, 'large', nowThisWeek),
      data,
      FULL_LARGE,
      nowThisWeek,
    );
    expect(full.week).toHaveLength(7);
    expect(full.week[0]).toMatchObject({ date: '2026-11-30', today: true, count: 0 });
    expect(full.week[1]).toMatchObject({ date: '2026-12-01', count: 1 });
    expect(full.entries.map((entry) => [entry.title, entry.date, entry.when])).toEqual([
      ['Spring Apprentice Showcase and Benefit', '2026-12-01', 'Tomorrow'],
      ['Weingart Foundation due', '2026-12-12', 'Dec 12'],
      ['Portside Youth Zine and Literacy Night', '2026-12-14', 'Dec 14'],
      ['California Arts Council report due', '2026-12-27', 'Dec 27'],
    ]);

    const summary = calendarStencilModel(
      calendarFace(data, 'large', nowThisWeek),
      data,
      SUMMARY_LARGE,
      nowThisWeek,
    );
    expect(summary.week).toHaveLength(7);
    expect(summary.entries).toEqual([]);

    const failedGrants = eventsPageFixture(grantReads(false, 'denied'));
    expect(
      calendarStencilModel(
        calendarFace(failedGrants, 'large', FIXTURE_NOW),
        failedGrants,
        FULL_LARGE,
        FIXTURE_NOW,
      ).zeroLine,
    ).toBe(GRANTS_FAILED);

    const loadingGrants = eventsPageFixture(grantReads(true, null));
    expect(
      calendarStencilModel(
        calendarFace(loadingGrants, 'large', FIXTURE_NOW),
        loadingGrants,
        FULL_LARGE,
        FIXTURE_NOW,
      ).zeroLine,
    ).toBe(GRANTS_LOADING);
  });
});
