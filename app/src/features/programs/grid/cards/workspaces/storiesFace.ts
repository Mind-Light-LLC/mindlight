/**
 * Stories (`stories`, PG-06, from the gallery): what its face shows at each size. Program
 * narratives, impact reports and field stories live inside each program's artifacts panel
 * (`ProgramArtifactsPanel`) and have no organization-wide server count yet, so the
 * face shows no invented or proxy number (`figure: null`) and says where they live. From
 * wide up it lists the programs with whether each carries a public blurb or internal
 * description on its record. Pure.
 */
import type { ChecklistModel, StencilView } from '@features/widgets';
import { sanitizeProgramDescription } from '../../../utils/sanitizeProgramDescription';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { readNotReady, type FaceFigure, type FaceModel, type FaceSize } from '../faceModel';

export const STORIES_PER_PROGRAM_NOTE =
  'Program narratives and stories are kept per program; open the card to pick one.';

export type StoriesProgram = ProgramsPageProgram & {
  public_blurb?: string | null;
};

export interface StoriesRow {
  programId: string;
  name: string;
  detail: string;
}

export interface StoriesReady {
  /** Always null until an organization-wide narrative and artifact count exists. */
  figure: FaceFigure | null;
  line: string;
  rows: StoriesRow[];
  hiddenCount: number;
}

export type StoriesFace = FaceModel<StoriesReady>;

export type StoriesFaceInput = Pick<ProgramsPageData, 'reads'> & {
  programs: readonly StoriesProgram[];
};

const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };
const STATUS_ORDER = ['active', 'planning', 'paused', 'completed'];

function statusOf(program: StoriesProgram): string {
  const raw = typeof program.status === 'string' ? program.status : '';
  return raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
}

function rank(status: string): number {
  const at = STATUS_ORDER.indexOf(status);
  if (at >= 0) return at;
  return status ? STATUS_ORDER.length : STATUS_ORDER.length + 1;
}

const byStatus = (a: string, b: string): number => rank(a) - rank(b) || a.localeCompare(b);

function summaryStateOf(program: StoriesProgram): string {
  if (sanitizeProgramDescription(program.public_blurb)) return 'Public blurb written';
  if (sanitizeProgramDescription(program.description)) return 'Description written';
  return 'No summary yet';
}

function orderStoriesPrograms(programs: readonly StoriesProgram[]): StoriesProgram[] {
  return [...programs].sort(
    (a, b) => byStatus(statusOf(a), statusOf(b)) || a.name.localeCompare(b.name),
  );
}

/** The Stories face: honest absence of an org-wide count, and per-program summary status as it grows. */
export function storiesFace(input: StoriesFaceInput, size: FaceSize = '1x1'): StoriesFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  if (input.programs.length === 0) {
    return {
      state: 'empty',
      sentence: 'No programs yet, so there are no program stories to write.',
    };
  }
  const ordered = orderStoriesPrograms(input.programs);
  const rows: StoriesRow[] = ordered.slice(0, ROWS[size]).map((program) => ({
    programId: program.id,
    name: program.name,
    detail: summaryStateOf(program),
  }));
  return {
    state: 'ready',
    figure: null,
    line: STORIES_PER_PROGRAM_NOTE,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : ordered.length - rows.length,
  };
}

/** Stencil checklist model for Stories (`stories`), counting all programs. */
export function storiesChecklistModel(
  input: StoriesFaceInput,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  if (input.reads.programs.state !== 'ready' || input.programs.length === 0) {
    return {
      done: 0,
      total: 0,
      items: [],
      zeroLine: 'No programs yet, so there are no program stories to write.',
    };
  }
  const ordered = orderStoriesPrograms(input.programs);
  const evaluated = ordered.map((program) => {
    const hasPublic = Boolean(sanitizeProgramDescription(program.public_blurb));
    const hasDesc = Boolean(sanitizeProgramDescription(program.description));
    return { program, hasPublic, hasDesc, hasSummary: hasPublic || hasDesc };
  });
  const done = evaluated.filter((item) => item.hasSummary).length;
  const total = evaluated.length;
  if (view.visibility === 'summary') {
    return { done, total, items: [], zeroLine: STORIES_PER_PROGRAM_NOTE };
  }
  return {
    done,
    total,
    items: evaluated.map(({ program, hasPublic, hasDesc, hasSummary }) => ({
      id: program.id,
      title: program.name,
      detail: summaryStateOf(program),
      state: hasSummary ? ('done' as const) : ('todo' as const),
      status: hasPublic
        ? { label: 'Public blurb', tone: 'ok' as const }
        : hasDesc
          ? { label: 'Description', tone: 'quiet' as const }
          : { label: 'Needs story', tone: 'warn' as const },
    })),
    zeroLine: STORIES_PER_PROGRAM_NOTE,
    action: { label: 'Open stories' },
  };
}
