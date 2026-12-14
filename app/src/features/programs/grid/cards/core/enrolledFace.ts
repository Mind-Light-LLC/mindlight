/**
 * People enrolled (`enrolled`): what its face shows at each size. The number is people with
 * an active enrollment right now (decided 2026-11-09). The server does not count it yet, so
 * it comes in as an input that may be absent. Absent, the face says so and shows no other
 * number in its place: not the 30-day served count, and not a count made in the browser
 * from a capped list of names. Capacity is not recorded, so counts stand alone and the face
 * says that too. Pure.
 */
import type { ChartModel, StencilView } from '@features/widgets';
import type { ActiveEnrollmentCount, ProgramsPageData } from '../../data/programsPageData';
import { readProgramCapacity } from '../../workbench/programWorkbenchData';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';

export const ACTIVE_COUNT_MISSING = 'Active count not available yet.';
export const NO_CAPACITY = 'Capacity is not recorded, so counts stand alone.';

export interface EnrolledRow {
  programId: string;
  name: string;
  figure: FaceFigure;
}

export interface EnrolledReady {
  /** People active in at least one program right now. Null when the record does not hold it. */
  figure: FaceFigure | null;
  /** Under the number. With no number, the one sentence saying why. */
  line: string;
  /** Never set yet: with no capacity recorded, no program can read as full. */
  needsPerson: boolean;
  /** Wide and up: each program's active people, most first. */
  rows: EnrolledRow[];
  /** Programs the face does not name. The card opens the full list. */
  hiddenCount: number;
}

export type EnrolledFace = FaceModel<EnrolledReady>;

export type EnrolledFaceInput = Pick<ProgramsPageData, 'programs' | 'reads'> & {
  /** The People enrolled number. Absent until the server counts it. */
  activeEnrollment?: ActiveEnrollmentCount | null;
};

/** How many programs each size names. 1x1 shows the total alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const people = (count: number): FaceFigure => ({
  value: count,
  unit: plural(count, 'person', 'people'),
});

/** The count as the record holds it, or null when it is absent or not a count at all. */
function heldCount(active: ActiveEnrollmentCount | null | undefined): ActiveEnrollmentCount | null {
  if (!active || !isCount(active.total)) return null;
  const { byProgram } = active;
  if (typeof byProgram !== 'object' || byProgram === null) return null;
  return Object.values(byProgram).every(isCount) ? active : null;
}

/** The People enrolled face: people active right now, then each program's share as it grows. */
export function enrolledFace(input: EnrolledFaceInput, size: FaceSize): EnrolledFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  if (input.programs.length === 0) {
    return { state: 'empty', sentence: 'No programs yet, so nobody is enrolled.' };
  }
  const active = heldCount(input.activeEnrollment);
  if (!active) {
    const line = ACTIVE_COUNT_MISSING;
    return { state: 'ready', figure: null, line, needsPerson: false, rows: [], hiddenCount: 0 };
  }
  const ranked = input.programs
    .map((program) => ({
      programId: program.id,
      name: program.name,
      count: active.byProgram[program.id] ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const rows = ranked
    .slice(0, ROWS[size])
    .map(({ programId, name, count }) => ({ programId, name, figure: people(count) }));
  return {
    state: 'ready',
    figure: people(active.total),
    line: NO_CAPACITY,
    needsPerson: false,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : ranked.length - rows.length,
  };
}

/** Stencil chart:meters model for People enrolled (`enrolled`). */
export function enrolledChartModel(
  input: EnrolledFaceInput,
  view: Pick<StencilView, 'visibility'>,
): ChartModel {
  const plotLabel = 'Active enrollment by program';
  const programCount = input.programs.length;
  if (input.reads.programs.state !== 'ready' || programCount === 0) {
    return {
      headline: { display: '0', unit: 'people', zero: true },
      plot: { variant: 'meters', rows: [] },
      plotLabel,
      zeroLine: 'No programs yet, so nobody is enrolled.',
    };
  }
  const active = heldCount(input.activeEnrollment);
  if (!active) {
    return {
      headline: { display: 'Count pending' },
      status: {
        label: `${countText(programCount)} ${plural(programCount, 'program', 'programs')} on record`,
        tone: 'ok',
      },
      plot: { variant: 'meters', rows: [] },
      plotLabel,
      zeroLine: ACTIVE_COUNT_MISSING,
    };
  }

  const ranked = input.programs
    .map((program) => ({
      id: program.id,
      name: program.name,
      count: active.byProgram[program.id] ?? 0,
      cap: readProgramCapacity(program),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const fullPrograms = ranked.filter((item) => item.cap !== null && item.count >= item.cap);
  const summary = view.visibility === 'summary';
  const headline = {
    display: countText(active.total),
    unit: plural(active.total, 'person', 'people'),
    zero: active.total === 0,
  };
  const status =
    fullPrograms.length > 0
      ? {
          label: summary
            ? `${countText(fullPrograms.length)} at capacity`
            : `${fullPrograms[0].name} is full`,
          tone: 'warn' as const,
        }
      : {
          label: `Across ${countText(programCount)} ${plural(programCount, 'program', 'programs')}`,
          tone: 'ok' as const,
        };

  if (summary) {
    return {
      headline,
      status,
      line: NO_CAPACITY,
      plot: { variant: 'meters', rows: [] },
      plotLabel,
      zeroLine: 'Totals only.',
    };
  }

  const totalDenominator = Math.max(1, active.total);
  const rows = ranked.map((item) => {
    if (item.cap !== null) {
      const openSeats = Math.max(0, item.cap - item.count);
      return {
        id: item.id,
        label: item.name,
        display:
          item.count >= item.cap
            ? 'At capacity'
            : `${countText(openSeats)} ${plural(openSeats, 'place', 'places')} open`,
        value: item.count,
        max: item.cap,
      };
    }
    const max = item.count >= totalDenominator ? item.count + 1 : totalDenominator;
    return {
      id: item.id,
      label: item.name,
      display: `${item.count.toLocaleString('en-US')} of ${active.total}`,
      value: item.count,
      max,
    };
  });

  return {
    headline,
    status,
    line: NO_CAPACITY,
    plot: { variant: 'meters', rows },
    plotLabel,
    zeroLine: 'No programs to display.',
    action: { label: 'Open enrollment roster' },
  };
}
