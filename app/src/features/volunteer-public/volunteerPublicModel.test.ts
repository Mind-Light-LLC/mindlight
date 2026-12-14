/**
 * What a stranger reads, and what the page refuses to invent.
 *
 * The rule under test is the honest-framing one: a field the row does not carry
 * renders as nothing, never as a placeholder or a zero that looks like a
 * measurement. Dates are given as literals rather than derived from "today",
 * because a fixture pinned to the run date decays into a false failure.
 */
import { describe, expect, it } from 'vitest';
import {
  formatCategory,
  formatOpportunityShiftWindow,
  formatOpportunityWhen,
  formatOpportunityWhere,
  spotsRemaining,
  toPublicOpportunities,
} from './volunteerPublicModel';

describe('when', () => {
  it('renders a date-only value on the day it says', () => {
    // Parsed as UTC midnight this reads as the 12th anywhere west of Greenwich,
    // which is how a Saturday shift ends up advertised on a Friday.
    expect(formatOpportunityWhen({ start_date: '2026-09-13' })).toContain('Sep 13, 2026');
  });

  it('renders a range only when the end differs', () => {
    expect(
      formatOpportunityWhen({ start_date: '2026-09-13', end_date: '2026-09-13' }),
    ).not.toContain(' to ');
    expect(formatOpportunityWhen({ start_date: '2026-09-13', end_date: '2026-09-20' })).toContain(
      ' to ',
    );
  });

  it('says nothing at all when the posting names no date', () => {
    expect(formatOpportunityWhen({})).toBeNull();
    expect(formatOpportunityWhen({ start_date: 'not a date' })).toBeNull();
  });

  it('reports a recurrence without a date, and drops one_time', () => {
    expect(formatOpportunityWhen({ recurrence: 'weekly' })).toBe('Repeats weekly');
    expect(formatOpportunityWhen({ recurrence: 'one_time' })).toBeNull();
  });

  it('appends shift window from startTime/endTime or shifts in recurrence_details', () => {
    expect(formatOpportunityShiftWindow({ startTime: '8:00 AM', endTime: '5:00 PM' })).toBe(
      '8:00 AM - 5:00 PM',
    );
    expect(formatOpportunityShiftWindow({ shifts: 'Morning 8 AM - 12 PM' })).toBe(
      'Morning 8 AM - 12 PM',
    );
    expect(formatOpportunityShiftWindow(null)).toBeNull();

    const when = formatOpportunityWhen({
      start_date: '2026-12-17',
      recurrence_details: { startTime: '8:00 AM', endTime: '5:00 PM' },
    });
    expect(when).toContain('Dec 17, 2026');
    expect(when).toContain('· 8:00 AM - 5:00 PM');
  });
});

describe('where', () => {
  it('says Remote for a virtual posting and ignores any address on it', () => {
    expect(formatOpportunityWhere({ is_virtual: true, city: 'Berkeley' })).toBe('Remote');
  });

  it('joins location, street address, city, state, and zip with deduplication', () => {
    expect(formatOpportunityWhere({ location: 'Berkeley', city: 'berkeley', state: 'CA' })).toBe(
      'Berkeley, CA',
    );
    expect(
      formatOpportunityWhere({
        location: 'San Lorenzo Family Help Center',
        address: '450 Paseo Grande',
        city: 'San Lorenzo',
        state: 'CA',
        zip: '94580',
      }),
    ).toBe('San Lorenzo Family Help Center, 450 Paseo Grande, San Lorenzo, CA, 94580');
  });

  it('says nothing when the posting names no place', () => {
    expect(formatOpportunityWhere({})).toBeNull();
    expect(formatOpportunityWhere({ city: '   ' })).toBeNull();
  });
});

describe('spots', () => {
  it('is null when the posting sets no target, rather than 0', () => {
    // 0 would read as "full" to a visitor. Not the same statement.
    expect(spotsRemaining({})).toBeNull();
    expect(spotsRemaining({ volunteers_needed: 0 })).toBeNull();
  });

  it('never goes negative when more people signed up than were needed', () => {
    expect(spotsRemaining({ volunteers_needed: 4, volunteers_filled: 9 })).toBe(0);
  });

  it('subtracts what is filled', () => {
    expect(spotsRemaining({ volunteers_needed: 10, volunteers_filled: 3 })).toBe(7);
  });
});

describe('category', () => {
  it('humanizes the stored taxonomy value', () => {
    expect(formatCategory('food_service')).toBe('Food Service');
    expect(formatCategory(null)).toBeNull();
  });
});

describe('the listing', () => {
  it('drops a row with no title instead of showing an untitled card', () => {
    const rows = [{ id: '1', title: 'Pantry shift' }, { id: '2' }, { id: '3', title: '  ' }];
    expect(toPublicOpportunities(rows).map((o) => o.id)).toEqual(['1']);
  });

  it('survives a non-array, which is what an errored fetch hands back', () => {
    expect(toPublicOpportunities(null)).toEqual([]);
    expect(toPublicOpportunities(undefined)).toEqual([]);
  });

  it('keeps the posting contact separate from the org contact', () => {
    const [row] = toPublicOpportunities([
      { id: '1', title: 'Pantry shift', contact_email: 'pantry@example.org' },
    ]);
    expect(row.contactEmail).toBe('pantry@example.org');
  });

  it('keeps only real strings out of skills_needed', () => {
    const [row] = toPublicOpportunities([
      { id: '1', title: 'Pantry shift', skills_needed: ['Spanish', '', null, 7] },
    ]);
    expect(row.skills).toEqual(['Spanish']);
  });
});

describe('freshness', () => {
  it('carries when the organization posted it and when it last changed', () => {
    const [row] = toPublicOpportunities([
      { id: 'o1', title: 'Pantry', created_at: '2026-09-01', updated_at: '2026-09-10' },
    ]);
    expect(row.postedAt).toContain('Sep 1, 2026');
    expect(row.updatedAt).toContain('Sep 10, 2026');
  });

  it('never invents a date the row does not carry', () => {
    const [row] = toPublicOpportunities([{ id: 'o1', title: 'Pantry' }]);
    expect(row.postedAt).toBeNull();
    expect(row.updatedAt).toBeNull();
  });
});
