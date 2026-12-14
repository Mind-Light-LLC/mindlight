import { describe, expect, it } from 'vitest';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_AVAILABLE_RECORD_SETS,
  STORE_BOARD_EXPECTED_COPY,
  STORE_BOARD_SELECTED_ID,
  STORE_PACK_FIXTURES,
} from './storePackFixtures';
import {
  fieldSummary,
  filterPacks,
  firstRestrictedField,
  formatCount,
  formatReviewed,
  formatUsedBy,
  groupPacks,
  mappingSentence,
} from './storeFormat';
import { proposeListMapping } from './storeMapping';

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;

describe('storeFormat', () => {
  it('formats singular and plural counts', () => {
    expect(formatCount(1, 'card')).toBe('1 card');
    expect(formatCount(4, 'card')).toBe('4 cards');
    expect(formatCount(1, 'list')).toBe('1 list');
    expect(formatCount(3, 'list')).toBe('3 lists');
    expect(formatCount(1, 'field')).toBe('1 field');
    expect(formatCount(7, 'field')).toBe('7 fields');
  });

  it('summarizes fields with first capitalized and the rest lowercased', () => {
    const studentsList = tutoringPack.lists.find((l) => l.key === 'students')!;
    expect(fieldSummary(studentsList.fields)).toBe(STORE_BOARD_EXPECTED_COPY.studentsDescription);
  });

  it('finds the first restricted field and counts extra restricted fields', () => {
    const students = tutoringPack.lists.find((l) => l.key === 'students')!;
    const tutors = tutoringPack.lists.find((l) => l.key === 'tutors')!;
    const sessions = tutoringPack.lists.find((l) => l.key === 'sessions')!;

    expect(firstRestrictedField(students.fields)?.label).toBe(
      STORE_BOARD_EXPECTED_COPY.studentsLock,
    );
    expect(firstRestrictedField(tutors.fields)?.label).toBe(STORE_BOARD_EXPECTED_COPY.tutorsLock);
    expect(firstRestrictedField(sessions.fields)).toBeNull();

    const multiRestricted = [
      { key: 'a', label: 'Guardian phone', type: 'phone' as const, audience: 'leads' as const },
      { key: 'b', label: 'SSN', type: 'text' as const, audience: 'admins' as const },
      { key: 'c', label: 'Notes', type: 'long_text' as const, audience: 'staff' as const },
    ];
    expect(firstRestrictedField(multiRestricted)?.label).toBe(
      'Guardian phone: leads only, +2 more',
    );
  });

  it('formats reviewed dates in UTC across timezones and appends year when not current', () => {
    const prevTz = process.env.TZ;
    const now2026 = new Date('2026-12-01T12:00:00Z');
    const now2027 = new Date('2027-01-15T12:00:00Z');
    try {
      for (const tz of ['America/Los_Angeles', 'UTC', 'Pacific/Auckland']) {
        process.env.TZ = tz;
        expect(formatReviewed('2026-11-18', now2026)).toBe(STORE_BOARD_EXPECTED_COPY.reviewed);
        expect(formatReviewed('2026-11-18', now2027)).toBe('Reviewed Nov 18, 2026');
      }
    } finally {
      process.env.TZ = prevTz;
    }
  });

  it('formats used-by counts with singular and plural', () => {
    expect(formatUsedBy(1)).toBe('Used by 1 nonprofit');
    expect(formatUsedBy(22)).toBe(STORE_BOARD_EXPECTED_COPY.usedBy);
  });

  it('builds mapping sentences for all variants including Oxford comma', () => {
    const boardMapping = proposeListMapping(tutoringPack, STORE_BOARD_AVAILABLE_RECORD_SETS);
    expect(mappingSentence(boardMapping, tutoringPack.lists.length)).toBe(
      STORE_BOARD_EXPECTED_COPY.mapping,
    );

    expect(mappingSentence([], 0)).toBe(
      'This workspace reads records you already have and needs no lists of its own.',
    );

    expect(
      mappingSentence(
        [
          { listKey: 'a', target: { kind: 'new' } },
          { listKey: 'b', target: { kind: 'new' } },
        ],
        2,
      ),
    ).toBe(
      'Phil found nothing of yours that fits yet. All 2 lists start empty, ready for your own spreadsheets.',
    );

    expect(
      mappingSentence([{ listKey: 'a', target: { kind: 'existing', recordSet: 'cases' } }], 1),
    ).toBe(
      'Phil will map it to what you already have: your Case Management records cover its one list.',
    );

    expect(
      mappingSentence(
        [
          { listKey: 'a', target: { kind: 'existing', recordSet: 'donors' } },
          { listKey: 'b', target: { kind: 'existing', recordSet: 'programs' } },
          { listKey: 'c', target: { kind: 'existing', recordSet: 'people' } },
        ],
        3,
      ),
    ).toBe(
      'Phil will map it to what you already have: your Programs, People, and Donors records cover all 3 lists.',
    );
  });

  it('filters packs by name, blurb, and nonprofit author org case-insensitively', () => {
    const byAuthor = filterPacks(MADE_BY_MIND_LIGHT_PACKS, SHARED_PACK_FIXTURES, '  northgate ');
    expect(byAuthor.mindLight).toHaveLength(0);
    expect(byAuthor.shared.map((p) => p.id)).toEqual(['after-school-tutoring']);
    expect(byAuthor.totalCount).toBe(1);

    const byBlurb = filterPacks(MADE_BY_MIND_LIGHT_PACKS, SHARED_PACK_FIXTURES, 'shelf stock');
    expect(byBlurb.mindLight.map((p) => p.id)).toEqual(['food-pantry']);
    expect(byBlurb.shared.map((p) => p.id)).toEqual(['weekly-food-distribution']);
    expect(byBlurb.totalCount).toBe(2);
  });

  it('groups packs into mindLight and shared arrays', () => {
    const grouped = groupPacks(STORE_PACK_FIXTURES);
    expect(grouped.mindLight).toHaveLength(5);
    expect(grouped.shared).toHaveLength(3);
  });
});
