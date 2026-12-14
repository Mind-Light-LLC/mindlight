import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, SHOWCASE, ZINE_NIGHT } from '../data/eventsPageFixture';
import {
  nextFace,
  nextFigureModel,
  RSVPS_MISSING,
  SHIFTS_MISSING,
  TICKETS_MISSING,
} from './nextFace';

const FULL_LARGE: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const FULL_1X1: StencilView = {
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  visibility: 'full',
};
const SUMMARY_LARGE: StencilView = { ...FULL_LARGE, visibility: 'summary' };

const face = (overrides = {}, size: Parameters<typeof nextFace>[1] = 'large') =>
  nextFace(eventsPageFixture(overrides), size, FIXTURE_NOW);
const ready = (overrides = {}) => {
  const model = face(overrides);
  if (model.state !== 'ready') throw new Error(`expected ready, got ${model.state}`);
  return model;
};

describe('nextFace', () => {
  it('names the next event, when it is and how far off', () => {
    expect(ready()).toMatchObject({
      eventId: SHOWCASE,
      eyebrow: 'NEXT · IN 15 DAYS',
      daysUntil: 15,
      date: { month: 'DEC', day: 1 },
      title: 'Spring Apprentice Showcase and Benefit',
      line: '6:00 PM · Warner Grand Annex Theater · 160 seats',
      seats: 160,
    });
  });

  it('gives every count its denominator', () => {
    expect(ready().tallies).toEqual([
      { label: 'RSVPs', figure: { value: 3, unit: 'of 160' }, note: null },
      { label: 'Tickets', figure: { value: 0, unit: 'of 160 sold' }, note: null },
      { label: 'Volunteers', figure: null, note: SHIFTS_MISSING },
    ]);
    const filled = ready({ volunteerShifts: { [SHOWCASE]: { filled: 0, total: 8 } } });
    expect(filled.tallies[2].figure).toEqual({ value: 0, unit: 'of 8 shifts filled' });
  });

  it('says a count is not available instead of showing zero', () => {
    const { tallies } = ready({ rsvps: null, tickets: null });
    expect(tallies.map((tally) => [tally.figure, tally.note])).toEqual([
      [null, RSVPS_MISSING],
      [null, TICKETS_MISSING],
      [null, SHIFTS_MISSING],
    ]);
  });

  it('says so when the event has no seat limit', () => {
    const open = nextFace(eventsPageFixture(), 'wide', new Date(2026, 11, 2, 9));
    expect(open).toMatchObject({ eventId: ZINE_NIGHT, seats: null });
    if (open.state !== 'ready') throw new Error('expected ready');
    expect(open.line).toBe('5:30 PM · Harbor Branch Library · Open capacity');
    expect(open.tallies[0].figure?.unit).toBe('answered, no seat limit set');
  });

  it('drops the tallies at 1x1', () => {
    expect(face({}, '1x1')).toMatchObject({ state: 'ready', tallies: [] });
  });

  it('is loading, failed or empty before it is ready', () => {
    const reads = eventsPageFixture().reads;
    expect(face({ reads: { ...reads, workspace: readOf(true, null) } })).toEqual({
      state: 'loading',
    });
    expect(face({ reads: { ...reads, workspace: readOf(false, 'offline') } })).toEqual({
      state: 'failed',
      sentence: 'Could not load your events.',
    });
    expect(face({ events: [] })).toEqual({
      state: 'empty',
      sentence: 'No upcoming events scheduled.',
    });
  });
});

describe('nextFigureModel', () => {
  it('maps ready, same-day Today without zero styling, tallies, and summary privacy', () => {
    const largeModel = nextFigureModel(face({}, 'large'), FULL_LARGE);
    expect(largeModel.value).toEqual({ display: '15', unit: 'days away' });
    expect(largeModel.status).toEqual({ label: 'DEC 1', tone: 'ok' });
    expect(largeModel.line).toContain('Spring Apprentice Showcase and Benefit');
    expect(largeModel.line).toContain(SHIFTS_MISSING);
    expect(largeModel.action).toEqual({
      label: 'Open event overview',
      target: { item: SHOWCASE },
    });

    const missingModel = nextFigureModel(face({ rsvps: null, tickets: null }, 'wide'), {
      size: { colSpan: 2, rowSpan: 1 },
      sizeClass: 'wide',
      visibility: 'full',
    });
    expect(missingModel.line).toContain(RSVPS_MISSING);
    expect(missingModel.line).toContain(TICKETS_MISSING);
    expect(missingModel.line).toContain(SHIFTS_MISSING);

    const smallModel = nextFigureModel(face({}, '1x1'), FULL_1X1);
    expect(smallModel.line).toBe(
      'Spring Apprentice Showcase and Benefit · 6:00 PM · Warner Grand Annex Theater · 160 seats',
    );

    const summaryModel = nextFigureModel(face({}, 'large'), SUMMARY_LARGE);
    expect(summaryModel.line).toBe('160 seats on the next event. Totals only.');
    expect(summaryModel.line).not.toContain('Spring Apprentice Showcase');
    expect(summaryModel.line).not.toContain('Warner Grand');

    const todayFace = nextFace(eventsPageFixture(), 'large', new Date(2026, 11, 1, 9, 0));
    const todayModel = nextFigureModel(todayFace, FULL_LARGE);
    expect(todayModel.value).toEqual({ display: 'Today' });
    expect(todayModel.value.zero).toBeUndefined();
    expect(todayModel.status).toEqual({ label: 'DEC 1', tone: 'warn' });

    const emptyModel = nextFigureModel(face({ events: [] }), FULL_LARGE);
    expect(emptyModel).toEqual({
      value: { display: '0', unit: 'days away', zero: true },
      status: { label: 'No event', tone: 'quiet' },
      line: 'No upcoming events scheduled.',
      action: { label: 'Open event overview' },
    });
  });
});
