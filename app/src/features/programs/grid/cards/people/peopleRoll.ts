/**
 * The people list behind Waitlist and Sign-ups to place, folded into counts as it arrives.
 * The server counts neither (maps/programs.md), so these cards count the rows of
 * `programsApi.listPeople`. Those rows carry names; the fold keeps only where each
 * enrollment stands and in which program, so no name reaches a face or the cache. The list
 * stops at its cap, newest first, and a count made from a capped list says it may be
 * incomplete. Pure.
 */

/** The read's cap: `LIST_CAP` in `supabase/functions/nonprofit-api/lib/caseSpine.ts`. */
export const PEOPLE_LIST_CAP = 500;

/** Where an enrollment stands (`program_enrollments.status`). */
export const ENROLLMENT_STATUSES = [
  'referred',
  'waitlisted',
  'active',
  'paused',
  'exited',
] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

/** One enrollment as the cards count it: no person, no dates, no notes. */
export interface RollEnrollment {
  programId: string;
  status: EnrollmentStatus;
}

export interface PeopleRoll {
  /** Each person the list returned, as their enrollments alone. */
  people: ReadonlyArray<readonly RollEnrollment[]>;
  /** The list reached its cap, so people added before the newest it holds are left out. */
  capped: boolean;
}

/** People with an enrollment in one status: each person once, and per program. */
export interface StatusCount {
  people: number;
  byProgram: ReadonlyMap<string, number>;
}

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null;
const isStatus = (value: unknown): value is EnrollmentStatus =>
  (ENROLLMENT_STATUSES as readonly unknown[]).includes(value);

function enrollmentsOf(person: Row): RollEnrollment[] {
  const rows: unknown[] = Array.isArray(person.enrollments) ? person.enrollments : [];
  return rows.flatMap((row) => {
    if (!isRow(row)) return [];
    const { program_id: programId, status } = row;
    return typeof programId === 'string' && programId !== '' && isStatus(status)
      ? [{ programId, status }]
      : [];
  });
}

/**
 * The roll from the read's answer, `{ people: [...] }`. Anything else is null, which the read
 * reports as a failure: an answer it cannot read never stands for nobody.
 */
export function peopleRollOf(data: unknown): PeopleRoll | null {
  if (!isRow(data) || !Array.isArray(data.people)) return null;
  const rows: unknown[] = data.people;
  return {
    people: rows.filter(isRow).map(enrollmentsOf),
    capped: rows.length >= PEOPLE_LIST_CAP,
  };
}

/** People with at least one enrollment in `status`, in the programs given and no others. */
export function countStatus(
  roll: PeopleRoll,
  status: EnrollmentStatus,
  programIds: ReadonlySet<string>,
): StatusCount {
  let people = 0;
  const byProgram = new Map<string, number>();
  for (const enrollments of roll.people) {
    const held = enrollments.filter((e) => e.status === status && programIds.has(e.programId));
    const programs = new Set(held.map((e) => e.programId));
    if (programs.size === 0) continue;
    people += 1;
    for (const id of programs) byProgram.set(id, (byProgram.get(id) ?? 0) + 1);
  }
  return { people, byProgram };
}
