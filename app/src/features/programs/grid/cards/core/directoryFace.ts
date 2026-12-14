/**
 * Programs (`directory`): what its face shows at each size. The number is how many programs
 * the organization runs, the line counts them by status, and from wide up the face names
 * each with its status, its lead and whether it is on the giving map. Places filled and
 * capacity are not recorded, so the face does not show them. Pure.
 */
import { v8Usd, type RosterModel, type StencilTone, type StencilView } from '@features/widgets';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { resolveProgramStaffing, type RosterMember } from '../../../utils/programStaff';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';

export interface DirectoryRow {
  programId: string;
  name: string;
  /** The recorded status in plain words, or null when none is recorded. */
  status: string | null;
  /**
   * The lead, when the program names one who is on today's team. Null claims nothing: it is
   * also null while the team list has not arrived, so a face never reads it as "no lead".
   */
  lead: string | null;
  /** On the giving map. False claims nothing either, for the same reason. */
  onMap: boolean;
}

export interface DirectoryReady {
  /** How many programs the organization runs. */
  figure: FaceFigure;
  /** Counts by status, active first: "2 active, 1 planning and 1 paused." */
  line: string;
  /** Never set: the directory itself asks nothing of a person. */
  needsPerson: boolean;
  /** Wide and up: active programs first, then by name. */
  rows: DirectoryRow[];
  /** Programs the face does not name. The card opens the full list. */
  hiddenCount: number;
}

export type DirectoryFace = FaceModel<DirectoryReady>;

export type DirectoryFaceInput = Pick<
  ProgramsPageData,
  'programs' | 'roster' | 'mappedProgramIds' | 'reads'
>;

export type DirectoryRosterInput = DirectoryFaceInput &
  Partial<Pick<ProgramsPageData, 'financials' | 'activeEnrollment'>>;

/** How many programs each size names. 1x1 shows the count and its line alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };
/** The statuses programs are created with, in the order a person reads them. */
const STATUS_ORDER = ['active', 'planning', 'paused', 'completed'];

/** The recorded status as words: `on_hold` reads "on hold". Empty when none is recorded. */
function statusOf(program: ProgramsPageProgram): string {
  const raw = typeof program.status === 'string' ? program.status : '';
  return raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
}

/** Known statuses first, any other status next, no status last. */
function rank(status: string): number {
  const at = STATUS_ORDER.indexOf(status);
  if (at >= 0) return at;
  return status ? STATUS_ORDER.length : STATUS_ORDER.length + 1;
}

const byStatus = (a: string, b: string): number => rank(a) - rank(b) || a.localeCompare(b);

function statusLine(programs: ProgramsPageProgram[]): string {
  const counts = new Map<string, number>();
  for (const status of programs.map(statusOf).sort(byStatus)) {
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const parts = [...counts].map(([status, count]) => `${count} ${status || 'with no status'}`);
  const last = parts.pop();
  return parts.length > 0 ? `${parts.join(', ')} and ${last}.` : `${last}.`;
}

function toRow(
  program: ProgramsPageProgram,
  roster: RosterMember[],
  mapped: Set<string>,
): DirectoryRow {
  const status = statusOf(program);
  return {
    programId: program.id,
    name: program.name,
    status: status ? status.charAt(0).toUpperCase() + status.slice(1) : null,
    lead: resolveProgramStaffing(program, roster).lead?.name ?? null,
    onMap: mapped.has(program.id),
  };
}

/** The Programs face: how many programs, by status, then each by name as it grows. */
export function directoryFace(input: DirectoryFaceInput, size: FaceSize): DirectoryFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  const { programs } = input;
  if (programs.length === 0) return { state: 'empty', sentence: 'No programs yet.' };
  const ordered = [...programs].sort(
    (a, b) => byStatus(statusOf(a), statusOf(b)) || a.name.localeCompare(b.name),
  );
  const rows = ordered
    .slice(0, ROWS[size])
    .map((program) => toRow(program, input.roster, input.mappedProgramIds));
  return {
    state: 'ready',
    figure: { value: programs.length, unit: plural(programs.length, 'program', 'programs') },
    line: statusLine(programs),
    needsPerson: false,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : programs.length - rows.length,
  };
}

function statusTone(status: string): StencilTone {
  if (status === 'active') return 'ok';
  if (status === 'paused') return 'warn';
  return 'quiet';
}

function budgetSummary(
  financials: ProgramsPageData['financials'] | undefined,
  programId: string,
): string | null {
  const fin = financials?.[programId];
  if (!fin || typeof fin.budget !== 'number' || fin.budget <= 0) return null;
  if (typeof fin.spend === 'number' && Number.isFinite(fin.spend)) {
    return `${Math.round((fin.spend / fin.budget) * 100)}% budget used`;
  }
  return `${v8Usd(fin.budget)} budget`;
}

function programMemberDetail(
  input: DirectoryRosterInput,
  program: ProgramsPageProgram,
  row: DirectoryRow,
): string | undefined {
  const enrolled =
    input.activeEnrollment !== undefined && input.activeEnrollment !== null
      ? `${countText(input.activeEnrollment.byProgram[program.id] ?? 0)} enrolled`
      : null;
  const parts = [
    enrolled,
    budgetSummary(input.financials, program.id),
    row.lead ? `led by ${row.lead}` : null,
    row.onMap ? 'on the map' : null,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(', ') : undefined;
}

/** Stencil model for the Programs (`directory`) card. */
export function directoryRosterModel(
  input: DirectoryRosterInput,
  view: Pick<StencilView, 'visibility'>,
): RosterModel {
  const face = directoryFace(input, '1x1');
  if (face.state !== 'ready') {
    return {
      total: 0,
      unit: 'programs',
      members: [],
      byStatus: [],
      zeroLine: 'No programs yet.',
    };
  }
  const counts = new Map<string, number>();
  for (const status of input.programs.map(statusOf).sort(byStatus)) {
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const statusCounts = [...counts].map(([status, count]) => ({
    label: status || 'with no status',
    tone: statusTone(status),
    count,
  }));
  const unit = plural(input.programs.length, 'program', 'programs');
  if (view.visibility === 'summary') {
    return {
      total: input.programs.length,
      unit,
      members: [],
      byStatus: statusCounts,
      zeroLine: 'No programs yet.',
    };
  }
  const ordered = [...input.programs].sort(
    (a, b) => byStatus(statusOf(a), statusOf(b)) || a.name.localeCompare(b.name),
  );
  const members = ordered.map((program) => {
    const rawStatus = statusOf(program);
    const row = toRow(program, input.roster, input.mappedProgramIds);
    return {
      id: program.id,
      title: program.name,
      kind: 'organization' as const,
      detail: programMemberDetail(input, program, row),
      status: {
        label: row.status ?? 'No status',
        tone: statusTone(rawStatus),
      },
    };
  });
  return {
    total: input.programs.length,
    unit,
    members,
    byStatus: statusCounts,
    zeroLine: 'No programs yet.',
    action: { label: 'Open directory' },
  };
}
