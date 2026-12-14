import { describe, expect, it } from 'vitest';
import { PEOPLE_LIST_CAP, countStatus, peopleRollOf } from './peopleRoll';

/** A person as `listPeople` sends one: names and contact details, then each enrollment. */
function person(name: string, enrollments: Array<[string, string]>) {
  return {
    id: `person-${name}`,
    display_name: name,
    first_name: name,
    email: `${name.toLowerCase()}@example.org`,
    phone: '555-0101',
    notes: 'Prefers mornings',
    enrollments: enrollments.map(([programId, status], at) => ({
      id: `enr-${name}-${at}`,
      program_id: programId,
      program_name: `Program ${programId}`,
      status,
      enrolled_at: '2026-10-01',
      owner_profile_id: 'owner-1',
    })),
  };
}

const PROGRAMS = new Set(['p-a', 'p-b']);

describe('peopleRollOf', () => {
  it('keeps where each enrollment stands and in which program, and no name or detail', () => {
    const roll = peopleRollOf({
      people: [
        person('Maya', [
          ['p-a', 'waitlisted'],
          ['p-b', 'active'],
        ]),
        person('Omar', []),
      ],
    });
    expect(roll).toEqual({
      people: [
        [
          { programId: 'p-a', status: 'waitlisted' },
          { programId: 'p-b', status: 'active' },
        ],
        [],
      ],
      capped: false,
    });
    const kept = JSON.stringify(roll);
    for (const detail of ['Maya', 'maya@example.org', '555-0101', 'mornings', 'person-']) {
      expect(kept).not.toContain(detail);
    }
  });

  it('drops an enrollment with no program or a status the record does not allow', () => {
    const roll = peopleRollOf({
      people: [
        {
          enrollments: [
            { program_id: '', status: 'waitlisted' },
            { program_id: 'p-a', status: 'pending' },
            { status: 'referred' },
            'not a row',
            { program_id: 'p-b', status: 'referred' },
          ],
        },
        'not a person',
      ],
    });
    expect(roll?.people).toEqual([[{ programId: 'p-b', status: 'referred' }]]);
  });

  it('reads an answer it cannot read as nothing, never as nobody', () => {
    for (const answer of [null, undefined, [], {}, { people: null }, { people: 'none' }]) {
      expect(peopleRollOf(answer)).toBeNull();
    }
  });

  it('marks the list capped once it holds as many people as the read returns at most', () => {
    const many = (count: number) => ({ people: Array.from({ length: count }, () => ({})) });
    expect(peopleRollOf(many(PEOPLE_LIST_CAP - 1))?.capped).toBe(false);
    expect(peopleRollOf(many(PEOPLE_LIST_CAP))?.capped).toBe(true);
  });
});

describe('countStatus', () => {
  const roll = peopleRollOf({
    people: [
      // Waitlisted twice in one program and once in another: one person, two programs.
      person('Ana', [
        ['p-a', 'waitlisted'],
        ['p-a', 'waitlisted'],
        ['p-b', 'waitlisted'],
      ]),
      person('Ben', [
        ['p-a', 'waitlisted'],
        ['p-b', 'referred'],
      ]),
      // Only in a program the page does not list.
      person('Cy', [['p-hidden', 'waitlisted']]),
      person('Di', [['p-b', 'exited']]),
    ],
  });

  it('counts each person once, and once per program, in the programs given', () => {
    if (!roll) throw new Error('the fixture should read');
    const waiting = countStatus(roll, 'waitlisted', PROGRAMS);
    expect(waiting.people).toBe(2);
    expect([...waiting.byProgram]).toEqual([
      ['p-a', 2],
      ['p-b', 1],
    ]);
    const referred = countStatus(roll, 'referred', PROGRAMS);
    expect(referred.people).toBe(1);
    expect([...referred.byProgram]).toEqual([['p-b', 1]]);
  });

  it('counts nobody when no one has an enrollment in that status', () => {
    if (!roll) throw new Error('the fixture should read');
    expect(countStatus(roll, 'paused', PROGRAMS)).toEqual({ people: 0, byProgram: new Map() });
    expect(countStatus(roll, 'waitlisted', new Set()).people).toBe(0);
  });
});
