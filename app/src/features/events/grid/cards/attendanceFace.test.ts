import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, OPEN_HOUSE, SHOWCASE } from '../data/eventsPageFixture';
import {
  ATTENDANCE_RSVPS_MISSING,
  attendanceFace,
  attendanceFigureModel,
  NO_CHECKINS_YET,
  NO_GUESTS_YET,
} from './attendanceFace';

const FULL_WIDE: StencilView = {
  size: { colSpan: 2, rowSpan: 1 },
  sizeClass: 'wide',
  visibility: 'full',
};
const SUMMARY_WIDE: StencilView = { ...FULL_WIDE, visibility: 'summary' };

const face = (
  overrides = {},
  size: Parameters<typeof attendanceFace>[1] = 'wide',
  now = FIXTURE_NOW,
) => attendanceFace(eventsPageFixture(overrides), size, now);

describe('attendanceFace', () => {
  it('shows the upcoming guest list before check-in starts and notes the last event', () => {
    expect(face()).toEqual({
      state: 'ready',
      eventId: SHOWCASE,
      eventTitle: 'Spring Apprentice Showcase and Benefit',
      figure: { value: 3, unit: 'of 160 on the guest list' },
      headline: NO_CHECKINS_YET,
      line: 'Spring Apprentice Showcase and Benefit · Dec 1',
      lastEventNote: 'Last event: 41 of 50 checked in at Fall Open House.',
    });
    expect(face({}, '1x1')).toMatchObject({ lastEventNote: null });
  });

  it('shows checked-in against expected when the most recent event is in the past', () => {
    const afterAll = new Date(2027, 0, 5, 9, 0);
    const pastOnly = eventsPageFixture().events.filter((e) => e.id === OPEN_HOUSE);
    expect(face({ events: pastOnly }, 'wide', afterAll)).toEqual({
      state: 'ready',
      eventId: OPEN_HOUSE,
      eventTitle: 'Fall Open House',
      figure: { value: 41, unit: 'of 50 checked in' },
      headline: '41 of 50 checked in',
      line: 'Fall Open House · Oct 10',
      lastEventNote: null,
    });
  });

  it('says RSVPs are not available instead of rendering zero when the list is null', () => {
    expect(face({ rsvps: null })).toMatchObject({
      state: 'ready',
      figure: null,
      headline: ATTENDANCE_RSVPS_MISSING,
      lastEventNote: null,
    });
    expect(face({ rsvps: [] })).toMatchObject({
      state: 'ready',
      figure: null,
      headline: NO_GUESTS_YET,
    });
  });

  it('is loading, failed, or empty before it is ready', () => {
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
      sentence: 'No events on record to check guests in for.',
    });
  });
});

describe('attendanceFigureModel', () => {
  it('distinguishes missing RSVPs, zero guests, awaiting check-in, checked-in, and summary', () => {
    const missing = attendanceFigureModel(face({ rsvps: null }), FULL_WIDE);
    expect(missing.value).toEqual({ display: 'Not available', unit: 'guest list' });
    expect(missing.status).toEqual({ label: 'RSVPs unavailable', tone: 'warn' });
    expect(missing.line).toContain(ATTENDANCE_RSVPS_MISSING);

    const noGuests = attendanceFigureModel(face({ rsvps: [] }), FULL_WIDE);
    expect(noGuests.value).toEqual({ display: '0', unit: 'guests on list', zero: true });
    expect(noGuests.status).toEqual({ label: NO_GUESTS_YET, tone: 'quiet' });

    const waiting = attendanceFigureModel(face(), FULL_WIDE);
    expect(waiting.value).toEqual({ display: '3', unit: 'of 160 on the guest list' });
    expect(waiting.status).toEqual({ label: NO_CHECKINS_YET, tone: 'quiet' });
    expect(waiting.line).toContain('Last event: 41 of 50 checked in at Fall Open House.');

    const pastOnly = eventsPageFixture().events.filter((e) => e.id === OPEN_HOUSE);
    const checkedIn = attendanceFigureModel(
      face({ events: pastOnly }, 'wide', new Date(2027, 0, 5, 9, 0)),
      FULL_WIDE,
    );
    expect(checkedIn.value).toEqual({ display: '41', unit: 'of 50 checked in' });
    expect(checkedIn.status).toEqual({ label: 'Checked in', tone: 'ok' });

    const summary = attendanceFigureModel(face(), SUMMARY_WIDE);
    expect(summary.line).toBe('Totals only.');
    expect(summary.line).not.toContain('Spring Apprentice Showcase');
    expect(summary.line).not.toContain('Fall Open House');
  });
});
