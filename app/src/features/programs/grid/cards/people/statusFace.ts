/**
 * Waitlist (`waitlist`) and Sign-ups to place (`intake`): what each face shows at each size.
 * Both count people by where an enrollment stands, waitlisted or referred, from the people
 * list (`peopleRoll.ts`), because the server counts neither. Each person counts once, only
 * the programs the page lists count, and a count from a capped list says it may be
 * incomplete. A face names programs, never people: the list carries names, and not everyone
 * who sees the card may see every name. Field reports are not sign-ups, so neither face
 * counts them (README, "Field reports are not sign-ups"). Pure.
 */
import type { ActionsModel, FigureModel, StencilView } from '@features/widgets';
import type { ProgramsPageData, ProgramsReadState } from '../../data/programsPageData';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';
import { PEOPLE_LIST_CAP, countStatus, type EnrollmentStatus, type PeopleRoll } from './peopleRoll';

export const MAY_BE_INCOMPLETE = `Counted from the ${PEOPLE_LIST_CAP} people added most recently, so it may be incomplete.`;

export interface StatusRow {
  programId: string;
  name: string;
  figure: FaceFigure;
}

export interface StatusReady {
  /** People in this status, each counted once however many programs they wait on. */
  figure: FaceFigure;
  /** Where they are, or that the count may be incomplete. */
  line: string;
  /** Wide and up: each program with someone in this status, most first. */
  rows: StatusRow[];
  /** Programs with someone in this status that the face does not name. */
  hiddenCount: number;
}

export type StatusFace = FaceModel<StatusReady>;

export type StatusFaceInput = Pick<ProgramsPageData, 'programs' | 'reads'> & {
  /** The people list: where its read stands and, once ready, the roll. */
  people: { state: ProgramsReadState; roll: PeopleRoll | null };
};

interface StatusCopy {
  status: EnrollmentStatus;
  /** The people list could not load. */
  failed: string;
  noPrograms: string;
  /** Nobody in this status, on a list that is complete. */
  nobody: string;
  /** Where they are, on a list that is complete, given the one program's name or how many. */
  where: (programs: string) => string;
}

/** How many programs each size names. 1x1 shows the count and its line alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };

const people = (count: number): FaceFigure => ({
  value: count,
  unit: plural(count, 'person', 'people'),
});

function buildStatusSummary(input: StatusFaceInput, copy: StatusCopy, redactSingleName = false) {
  const notReady =
    readNotReady(input.reads.programs, 'Could not load your programs.') ??
    readNotReady({ state: input.people.state, error: null }, copy.failed);
  if (notReady) return notReady;
  if (input.programs.length === 0) return { state: 'empty' as const, sentence: copy.noPrograms };
  const { roll } = input.people;
  if (!roll) return { state: 'loading' as const };
  const names = new Map(input.programs.map((program) => [program.id, program.name]));
  const count = countStatus(roll, copy.status, new Set(names.keys()));
  if (count.people === 0 && !roll.capped) {
    return { state: 'empty' as const, sentence: copy.nobody };
  }
  const ranked = [...count.byProgram]
    .map(([programId, waiting]) => ({ programId, name: names.get(programId) ?? '', waiting }))
    .sort((a, b) => b.waiting - a.waiting || a.name.localeCompare(b.name));
  const onlyName = !redactSingleName && ranked.length === 1 ? ranked[0].name : '';
  const programs = onlyName || `${ranked.length} ${plural(ranked.length, 'program', 'programs')}`;
  return {
    state: 'ready' as const,
    figure: people(count.people),
    line: roll.capped ? MAY_BE_INCOMPLETE : copy.where(programs),
    capped: roll.capped,
    ranked,
  };
}

function statusFace(input: StatusFaceInput, size: FaceSize, copy: StatusCopy): StatusFace {
  const summary = buildStatusSummary(input, copy);
  if (summary.state !== 'ready') return summary;
  const rows = summary.ranked
    .slice(0, ROWS[size])
    .map(({ programId, name, waiting }) => ({ programId, name, figure: people(waiting) }));
  return {
    state: 'ready',
    figure: summary.figure,
    line: summary.line,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : summary.ranked.length - rows.length,
  };
}

const WAITLIST: StatusCopy = {
  status: 'waitlisted',
  failed: 'Could not load who is waiting.',
  noPrograms: 'No programs yet, so nobody is waiting.',
  nobody: 'Nobody is waiting for a place.',
  where: (programs) => `Waiting for a place in ${programs}.`,
};

const INTAKE: StatusCopy = {
  status: 'referred',
  failed: 'Could not load who needs placing.',
  noPrograms: 'No programs yet, so there is nobody to place.',
  nobody: 'No sign-ups are waiting to be placed.',
  where: (programs) => `Referred to ${programs} and not placed yet.`,
};

/** Waitlist: people with a waitlisted enrollment, waiting for a place. */
export function waitlistFace(input: StatusFaceInput, size: FaceSize): StatusFace {
  return statusFace(input, size, WAITLIST);
}

/** Sign-ups to place: people referred to a program and not placed in it yet. */
export function intakeFace(input: StatusFaceInput, size: FaceSize): StatusFace {
  return statusFace(input, size, INTAKE);
}

/** Stencil figure model for Waitlist (`waitlist`). */
export function waitlistFigureModel(
  input: StatusFaceInput,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const summary = buildStatusSummary(input, WAITLIST, view.visibility === 'summary');
  if (summary.state !== 'ready') {
    return {
      value: { display: '0', unit: 'people', zero: true },
      line: 'Nobody is waiting for a place.',
    };
  }
  return {
    value: {
      display: countText(summary.figure.value),
      unit: summary.figure.unit,
      zero: summary.figure.value === 0,
    },
    status: summary.capped ? { label: 'May be incomplete', tone: 'warn' } : undefined,
    line: summary.line,
  };
}

/** Stencil actions model for Sign-ups to place (`intake`). */
export function intakeActionsModel(
  input: StatusFaceInput,
  view: Pick<StencilView, 'visibility'>,
): ActionsModel {
  const summary = buildStatusSummary(input, INTAKE, view.visibility === 'summary');
  if (summary.state !== 'ready') {
    return {
      total: 0,
      unit: 'people',
      items: [],
      zeroLine: 'No sign-ups are waiting to be placed.',
    };
  }
  const zeroLine = summary.capped ? MAY_BE_INCOMPLETE : 'No sign-ups are waiting to be placed.';
  if (view.visibility === 'summary') {
    return {
      total: summary.figure.value,
      unit: summary.figure.unit,
      items: [],
      zeroLine,
    };
  }
  return {
    total: summary.figure.value,
    unit: summary.figure.unit,
    items: summary.ranked.map((row) => ({
      id: row.programId,
      title: row.name,
      detail: summary.capped ? 'From recent 500 people' : undefined,
      status: {
        label: `${countText(row.waiting)} ${plural(row.waiting, 'person', 'people')}`,
        tone: 'warn',
      },
    })),
    zeroLine,
    action: { label: 'Open intake triage' },
  };
}
