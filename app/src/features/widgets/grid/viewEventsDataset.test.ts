import { beforeEach, describe, expect, it, vi } from 'vitest';

const { list, queryRsvps } = vi.hoisted(() => ({ list: vi.fn(), queryRsvps: vi.fn() }));
vi.mock('@api/domains/events', () => ({ eventsApi: { list, queryRsvps } }));

import { evaluateViewDescriptor } from './viewEvaluator';
import {
  eventRsvpHeadline,
  loadEventRsvpRows,
  mapEventRsvpRows,
  normalizeEventRows,
  type EventRsvpViewRow,
} from './viewEventsDataset';

const NOW = new Date('2026-12-09T12:00:00Z');
const GALA = {
  id: 'ev-gala',
  title: 'Spring Gala',
  event_date: '2027-03-14T02:00:00Z',
  registration_deadline: '2027-03-01T00:00:00Z',
  max_capacity: 120,
};
const PAST = { id: 'ev-old', title: 'Fall Mixer', event_date: '2026-10-01T02:00:00Z' };
const PICNIC = { id: 'ev-picnic', title: 'Volunteer Picnic', event_date: '2026-12-20T18:00:00Z' };

const rsvp = (status: string | null, createdAt: string, eventId = 'ev-gala') => ({
  event_id: eventId,
  status,
  created_at: createdAt,
  guest_name: 'Ada Example',
  guest_email: 'ada@example.org',
});

const galaRsvps = [
  ...Array.from({ length: 50 }, () => rsvp('committed', '2026-11-01T00:00:00Z')),
  ...Array.from({ length: 8 }, () => rsvp('attending', '2026-12-05T00:00:00Z')),
  rsvp('checked_in', '2026-12-08T00:00:00Z'),
  rsvp(null, '2026-12-08T00:00:00Z'),
  rsvp('committed', '2026-12-09T00:00:00Z'),
  rsvp('cancelled', '2026-12-08T00:00:00Z'),
  rsvp('waitlisted', '2026-12-08T00:00:00Z'),
];

describe('mapEventRsvpRows', () => {
  it('counts only seat-holding statuses and the last seven days as new', () => {
    const [gala] = mapEventRsvpRows([GALA], galaRsvps, NOW);
    expect(gala).toEqual({
      id: 'ev-gala',
      title: 'Spring Gala',
      eventAt: GALA.event_date,
      closeAt: GALA.registration_deadline,
      capacityCount: 120,
      rsvpCount: 61,
      newRsvpCount: 11,
    });
  });

  it('drops past events, sorts soonest first and never carries a person', () => {
    const rows = mapEventRsvpRows([GALA, PAST, PICNIC], galaRsvps, NOW);
    expect(rows.map((r) => r.id)).toEqual(['ev-picnic', 'ev-gala']);
    expect(rows[0]).toMatchObject({ capacityCount: 0, rsvpCount: 0, closeAt: PICNIC.event_date });
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain('Ada');
    expect(serialized).not.toContain('@example.org');
  });

  it('tolerates junk input', () => {
    expect(mapEventRsvpRows(null, undefined, NOW)).toEqual([]);
    expect(mapEventRsvpRows([null, 'x'], [42], NOW)).toEqual([]);
  });
});

describe('normalizeEventRows and eventRsvpHeadline', () => {
  const gala: EventRsvpViewRow = mapEventRsvpRows([GALA], galaRsvps, NOW)[0] as EventRsvpViewRow;

  it('gives one bucket per event with a seats sublabel', () => {
    const [bucket] = normalizeEventRows([gala], NOW);
    expect(bucket).toMatchObject({
      recordLabel: 'Spring Gala',
      groupLabel: 'Open',
      sublabel: '61 of 120',
      value: 61,
      ratio: 51,
    });
    const closed = normalizeEventRows([gala], new Date('2027-03-05T00:00:00Z'));
    expect(closed[0]?.groupLabel).toBe('Closed');
  });

  it('reads "61 of 120" for one capped event and totals across several', () => {
    expect(eventRsvpHeadline([gala])).toEqual({
      value: '61 of 120',
      sub: '11 new this week across Spring Gala',
    });
    const picnic: EventRsvpViewRow = { ...gala, id: 'p', title: 'Picnic', capacityCount: 0 };
    expect(eventRsvpHeadline([gala, picnic]).value).toBe('122 RSVPs');
    expect(eventRsvpHeadline([gala, picnic]).sub).toBe('22 new this week across 2 events');
  });
});

describe('evaluateViewDescriptor on event_rsvps', () => {
  it('renders the gala goal as a ring with the seats label', () => {
    const events = mapEventRsvpRows([GALA], galaRsvps, NOW);
    const res = evaluateViewDescriptor(
      { title: 'Track Gala RSVPs', mark: 'rings', dataset: 'event_rsvps', detailLevel: 'summary' },
      'summary',
      { events },
    );
    expect(res.empty).toBe(false);
    expect(res.headlineValue).toBe('61 of 120');
    expect(res.headlineSub).toBe('11 new this week across Spring Gala');
    expect(res.markModel.mark).toBe('rings');
    if (res.markModel.mark === 'rings') {
      expect(res.markModel.rings[0]).toMatchObject({
        label: 'Spring Gala',
        pct: 51,
        valueLabel: '61 of 120',
      });
    }
  });

  it('is empty when the organization has no upcoming events', () => {
    const res = evaluateViewDescriptor(
      { title: 'Track Gala RSVPs', mark: 'rings', dataset: 'event_rsvps', detailLevel: 'summary' },
      'full',
      { events: [] },
    );
    expect(res.empty).toBe(true);
  });
});

describe('loadEventRsvpRows', () => {
  beforeEach(() => {
    list.mockReset();
    queryRsvps.mockReset();
  });

  it('selects only event_id, status and created_at for the listed events', async () => {
    list.mockResolvedValue({ data: [GALA], error: null });
    const calls: { select?: string; inColumn?: string; ids?: readonly string[] } = {};
    queryRsvps.mockImplementation(async (build: (q: unknown) => unknown) => {
      const q = {
        select(columns: string) {
          calls.select = columns;
          return q;
        },
        in(column: string, ids: readonly string[]) {
          calls.inColumn = column;
          calls.ids = ids;
          return q;
        },
        limit() {
          return q;
        },
      };
      build(q);
      return { data: [rsvp('committed', '2026-12-08T00:00:00Z')], error: null };
    });

    const rows = await loadEventRsvpRows('np-1');
    expect(list).toHaveBeenCalledWith('np-1');
    expect(calls).toEqual({
      select: 'event_id, status, created_at',
      inColumn: 'event_id',
      ids: ['ev-gala'],
    });
    expect(rows[0]?.rsvpCount).toBe(1);
  });

  it('skips the RSVP read when there are no events', async () => {
    list.mockResolvedValue({ data: [], error: null });
    expect(await loadEventRsvpRows('np-1')).toEqual([]);
    expect(queryRsvps).not.toHaveBeenCalled();
  });
});
