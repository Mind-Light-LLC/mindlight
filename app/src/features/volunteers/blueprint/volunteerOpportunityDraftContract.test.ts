import { describe, expect, it } from 'vitest';
import { CATEGORY_META } from '../opportunities-subtab/constants';
import {
  VOLUNTEER_CATEGORY_EMOJI,
  VOLUNTEER_CATEGORY_LABELS,
  VOLUNTEER_CATEGORY_OPTIONS,
  VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT as CONTRACT,
  composeLocalTimestamp,
  opportunityRecordToDraft,
  toCreateData,
} from './volunteerOpportunityDraftContract';

/** A draft that passes every check, so each case can break exactly one thing. */
function validDraft(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...CONTRACT.empty(),
    title: 'Saturday Food Pantry Volunteer',
    category: 'food_bank',
    ...overrides,
  };
}

function issuesOf(candidate: unknown): Array<{ field: string; message: string }> {
  const result = CONTRACT.validate(candidate);
  return 'issues' in result ? result.issues : [];
}

describe('volunteer opportunity draft contract', () => {
  it('declares the volunteer_opportunity record type', () => {
    expect(CONTRACT.recordType).toBe('volunteer_opportunity');
  });

  it('an empty draft fails on the title and the category, nothing else', () => {
    expect(issuesOf(CONTRACT.empty()).map((i) => i.field)).toEqual(['title', 'category']);
  });

  it('rejects a non-object candidate', () => {
    expect(issuesOf('not a draft')).toEqual([
      { field: 'draft', message: 'Draft must be an object.' },
    ]);
  });

  it('rejects a category outside the closed taxonomy', () => {
    const fields = issuesOf(validDraft({ category: 'underwater_basket_weaving' })).map(
      (i) => i.field,
    );
    expect(fields).toContain('category');
  });

  it('rejects asking for zero volunteers', () => {
    expect(issuesOf(validDraft({ volunteers_needed: 0 }))).toContainEqual({
      field: 'volunteers_needed',
      message: 'Ask for at least one volunteer.',
    });
  });

  it('rejects a fractional crew size', () => {
    expect(issuesOf(validDraft({ volunteers_needed: 2.5 })).map((i) => i.field)).toContain(
      'volunteers_needed',
    );
  });

  it('rejects a malformed time', () => {
    expect(issuesOf(validDraft({ start_time: '9am' })).map((i) => i.field)).toContain('start_time');
  });

  it('rejects an end that lands before the start', () => {
    const issues = issuesOf(
      validDraft({
        start_date: '2026-09-12',
        start_time: '14:00',
        end_date: '2026-09-12',
        end_time: '09:00',
      }),
    );
    expect(issues).toContainEqual({ field: 'end_date', message: 'The end is before the start.' });
  });

  it('accepts an end after the start on the same day', () => {
    const issues = issuesOf(
      validDraft({
        start_date: '2026-09-12',
        start_time: '09:00',
        end_date: '2026-09-12',
        end_time: '14:00',
      }),
    );
    expect(issues).toEqual([]);
  });

  it('rejects a contact email that is not an address', () => {
    expect(
      issuesOf(validDraft({ contact_email: 'coordinator at org' })).map((i) => i.field),
    ).toContain('contact_email');
  });

  it('leaves an absent contact email alone', () => {
    expect(issuesOf(validDraft({ contact_email: null }))).toEqual([]);
  });

  // A bare candidate is what Phil's staged-creation path would hand over. It
  // must state a crew size: `empty()`'s default of 5 belongs to the composer's
  // starting position, and parse does not invent one on somebody's behalf.
  it('makes a bare candidate say how many volunteers it wants', () => {
    const issues = issuesOf({ title: 'Pantry shift', category: 'food_bank' });
    expect(issues).toEqual([
      { field: 'volunteers_needed', message: 'Ask for at least one volunteer.' },
    ]);
  });

  it('derives the icon from the category when a candidate carries none', () => {
    const result = CONTRACT.validate({
      title: 'Pantry shift',
      category: 'food_bank',
      volunteers_needed: 6,
    });
    if (!('draft' in result)) throw new Error(`expected valid, got ${JSON.stringify(result)}`);
    expect(result.draft.icon).toBe(VOLUNTEER_CATEGORY_EMOJI.food_bank);
  });

  // Through `parse` rather than `validate`: a valid draft always carries a
  // category, so the fallback is only reachable on a partial record.
  it('falls back to the general mark when no category implies one', () => {
    expect(opportunityRecordToDraft({ title: 'Pantry shift' }).icon).toBe(
      VOLUNTEER_CATEGORY_EMOJI.general,
    );
  });
});

describe('toCreateData', () => {
  it('emits the columns the create path writes, and no nonprofit_id', () => {
    const result = CONTRACT.validate(
      validDraft({
        description: '  ',
        start_date: '2026-09-12',
        start_time: '09:00',
        volunteers_needed: 12,
        skills_needed: ['lifting', '  '],
        contact_email: 'coordinator@org.org',
      }),
    );
    if (!('draft' in result)) throw new Error(`expected valid, got ${JSON.stringify(result)}`);

    const data = toCreateData(result.draft);
    expect(data.title).toBe('Saturday Food Pantry Volunteer');
    expect(data.category).toBe('food_bank');
    // The draft spread `empty()`, so it carried the general mark explicitly and
    // the category does not get to overrule it.
    expect(data.icon).toBe(VOLUNTEER_CATEGORY_EMOJI.general);
    expect(data.volunteers_needed).toBe(12);
    expect(data.skills_needed).toEqual(['lifting']);
    expect(data.status).toBe('active');
    // Whitespace-only description parses to null rather than reaching the column.
    expect(data.description).toBeNull();
    expect(data).not.toHaveProperty('nonprofit_id');
    // Not a column: the sheet has nowhere to persist provenance on this table.
    expect(data).not.toHaveProperty('workspace_config');
  });

  it('composes the start as local time, not UTC midnight', () => {
    const result = CONTRACT.validate(validDraft({ start_date: '2026-09-12' }));
    if (!('draft' in result)) throw new Error('expected valid');

    const data = toCreateData(result.draft);
    // The stored instant must read back as the 12th in the machine's own zone.
    // `new Date('2026-09-12')` would be UTC midnight, which is the 11th in the
    // Americas, and the record card renders through toLocaleDateString.
    expect(new Date(data.start_date as string).getDate()).toBe(12);
    expect(new Date(data.start_date as string).getMonth()).toBe(8);
  });

  it('leaves the dates null when none were picked', () => {
    const result = CONTRACT.validate(validDraft());
    if (!('draft' in result)) throw new Error('expected valid');
    const data = toCreateData(result.draft);
    expect(data.start_date).toBeNull();
    expect(data.end_date).toBeNull();
  });
});

describe('composeLocalTimestamp', () => {
  it('defaults a dateless time to null and a timeless date to local midnight', () => {
    expect(composeLocalTimestamp(null, '09:00')).toBeNull();
    expect(composeLocalTimestamp('2026-09-12', null)).toBe('2026-09-12T00:00');
    expect(composeLocalTimestamp('2026-09-12', '09:30')).toBe('2026-09-12T09:30');
  });

  it('trims a full timestamp back to its date part', () => {
    expect(composeLocalTimestamp('2026-09-12T22:00:00.000Z', '09:30')).toBe('2026-09-12T09:30');
  });
});

describe('opportunityRecordToDraft', () => {
  it('splits a stored timestamp back into the date and time the composer edits', () => {
    const stored = new Date(2026, 8, 12, 9, 30).toISOString();
    const draft = opportunityRecordToDraft({
      title: 'Pantry shift',
      category: 'food_bank',
      start_date: stored,
      volunteers_needed: 8,
    });
    expect(draft.start_date).toBe('2026-09-12');
    expect(draft.start_time).toBe('09:30');
    expect(draft.volunteers_needed).toBe(8);
  });

  it('round-trips a record through the draft and back to a create payload', () => {
    const draft = opportunityRecordToDraft({
      title: 'Pantry shift',
      category: 'food_bank',
      icon: '🍽️',
      is_virtual: false,
      volunteers_needed: 8,
      start_date: new Date(2026, 8, 12, 9, 0).toISOString(),
    });
    const result = CONTRACT.validate(draft);
    if (!('draft' in result)) throw new Error(`expected valid, got ${JSON.stringify(result)}`);
    const data = toCreateData(result.draft);
    expect(data.title).toBe('Pantry shift');
    expect(new Date(data.start_date as string).getHours()).toBe(9);
  });
});

describe('taxonomy drift guard', () => {
  it('the contract ids are exactly the ids the record card renders', () => {
    expect([...VOLUNTEER_CATEGORY_OPTIONS].sort()).toEqual(Object.keys(CATEGORY_META).sort());
  });

  it('every category has a label and an emoji', () => {
    for (const id of VOLUNTEER_CATEGORY_OPTIONS) {
      expect(VOLUNTEER_CATEGORY_LABELS[id]).toBeTruthy();
      expect(VOLUNTEER_CATEGORY_EMOJI[id]).toBeTruthy();
    }
  });
});
