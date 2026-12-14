/**
 * Programs without a lead (`openings`, PG-08): what its face shows at each size. Open
 * places and open roles are not recorded anywhere on a program or a shift, so a program
 * with no lead on the team is the one opening the record holds (questions.md, Programs #3).
 * Because today's team read arrives empty and drops its own failure, an empty team list
 * claims nothing: the face says the team list is not available yet and never counts every
 * program as unled (README, "Reads that cannot say they failed"). Pure.
 */
import type { FigureModel } from '@features/widgets';
import { resolveProgramStaffing, type RosterMember } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';

export const TEAM_ROSTER_MISSING = 'Team list not available yet, so leads cannot be checked.';
export const EVERY_PROGRAM_LED = 'Every program has a lead on the team.';

export interface OpeningsRow {
  programId: string;
  name: string;
  /** The recorded status in plain words, or null when none is recorded. */
  status: string | null;
}

export interface OpeningsReady {
  /** Programs with no lead on today's team. Null while the team list is empty. */
  figure: FaceFigure | null;
  /** Context for the count, or why the count cannot be checked yet. */
  line: string;
  /** True when at least one program needs a lead named. */
  needsPerson: boolean;
  /** Wide and up: active programs without a lead first, then by name. */
  rows: OpeningsRow[];
  /** Unled programs the face does not name. */
  hiddenCount: number;
}

export type OpeningsFace = FaceModel<OpeningsReady>;

export type OpeningsFaceInput = Pick<ProgramsPageData, 'programs' | 'roster' | 'reads'>;

/** How many unled programs each size names. 1x1 shows the count and its line alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };
const STATUS_ORDER = ['active', 'planning', 'paused', 'completed'];

function statusOf(program: ProgramsPageProgram): string {
  const raw = typeof program.status === 'string' ? program.status : '';
  return raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
}

function rank(status: string): number {
  const at = STATUS_ORDER.indexOf(status);
  if (at >= 0) return at;
  return status ? STATUS_ORDER.length : STATUS_ORDER.length + 1;
}

const byStatus = (a: string, b: string): number => rank(a) - rank(b) || a.localeCompare(b);

function hasLeadOnTeam(program: ProgramsPageProgram, roster: RosterMember[]): boolean {
  return resolveProgramStaffing(program, roster).lead !== null;
}

function openingsLine(unledCount: number, totalCount: number): string {
  if (totalCount === 1) return 'No lead on the team. Open roles are not recorded.';
  if (unledCount === totalCount) {
    return `All ${totalCount} programs. Open roles are not recorded.`;
  }
  return `Out of ${totalCount} programs. Open roles are not recorded.`;
}

/** Programs without a lead: counts only what the team list proves, never guessing from empty. */
export function openingsFace(input: OpeningsFaceInput, size: FaceSize = '1x1'): OpeningsFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  const { programs, roster } = input;
  if (programs.length === 0) return { state: 'empty', sentence: 'No programs yet.' };
  if (roster.length === 0) {
    return {
      state: 'ready',
      figure: null,
      line: TEAM_ROSTER_MISSING,
      needsPerson: false,
      rows: [],
      hiddenCount: 0,
    };
  }
  const unled = programs
    .filter((program) => !hasLeadOnTeam(program, roster))
    .sort((a, b) => byStatus(statusOf(a), statusOf(b)) || a.name.localeCompare(b.name));
  if (unled.length === 0) return { state: 'empty', sentence: EVERY_PROGRAM_LED };
  const rows: OpeningsRow[] = unled.slice(0, ROWS[size]).map((program) => {
    const status = statusOf(program);
    return {
      programId: program.id,
      name: program.name,
      status: status ? status.charAt(0).toUpperCase() + status.slice(1) : null,
    };
  });
  return {
    state: 'ready',
    figure: { value: unled.length, unit: plural(unled.length, 'program', 'programs') },
    line: openingsLine(unled.length, programs.length),
    needsPerson: true,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : unled.length - rows.length,
  };
}

/** Stencil figure model for Programs without a lead (`openings`). */
export function openingsFigureModel(input: OpeningsFaceInput): FigureModel {
  const face = openingsFace(input, '1x1');
  if (face.state !== 'ready' || face.figure === null) {
    return {
      value: { display: 'Team loading' },
      status: { label: 'Team pending', tone: 'quiet' },
      line: face.state === 'ready' ? face.line : TEAM_ROSTER_MISSING,
    };
  }
  return {
    value: {
      display: countText(face.figure.value),
      unit: face.figure.unit,
      zero: face.figure.value === 0,
    },
    status: face.needsPerson ? { label: 'Assign a lead', tone: 'warn' } : undefined,
    line: face.line,
  };
}
