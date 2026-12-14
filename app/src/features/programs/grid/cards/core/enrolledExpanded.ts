/**
 * Pure model builder for the People enrolled (`enrolled`) expanded stencil (`graph-explorer`,
 * donut). Reads real program and enrollment figures from `ProgramsPageData`. When borrowed
 * (`data.bodies` is null), offers totals only plus an action to open Programs. At `summary`
 * visibility, omits all program and person names.
 */
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedChip,
  type ExpandedMetric,
  type ExpandedStencilHandlers,
  type GraphExplorerModel,
} from '@features/widgets';
import type {
  ActiveEnrollmentCount,
  ProgramsPageData,
  ProgramsPageProgram,
} from '../../data/programsPageData';
import { readProgramCapacity } from '../../workbench/programWorkbenchData';
import { countOf, programsReadState } from '../expandedModelState';

const ZERO_LINE = 'No programs yet, so nobody is enrolled.';
const MAX_RINGS = 3;
const MAX_LENS_PROGRAMS = 4;

export interface EnrolledExpandedInput {
  readonly data: ProgramsPageData;
  readonly visibility: 'full' | 'summary';
  readonly selectedProgramId: string;
  readonly sessionCount: number;
  readonly canLogSession: boolean;
  readonly handlers?: ExpandedStencilHandlers;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function validActiveCount(
  active: ActiveEnrollmentCount | null | undefined,
): ActiveEnrollmentCount | null {
  if (!active || !isCount(active.total)) return null;
  if (typeof active.byProgram !== 'object' || active.byProgram === null) return null;
  return Object.values(active.byProgram).every(isCount) ? active : null;
}

function statusBucket(program: ProgramsPageProgram): 'active' | 'planning' | 'paused' {
  const raw = typeof program.status === 'string' ? program.status.trim().toLowerCase() : 'active';
  if (raw === 'planning') return 'planning';
  if (raw === 'paused' || raw === 'completed') return 'paused';
  return 'active';
}

function buildHeaderActions(
  data: ProgramsPageData,
  visibility: 'full' | 'summary',
  canLogSession: boolean,
): readonly ExpandedAction[] {
  if (!data.bodies) {
    return [
      { id: 'open-programs', label: clampStencilText('Open Programs', 'cta'), tone: 'primary' },
    ];
  }
  if (visibility === 'summary') return [];
  const actions: ExpandedAction[] = [
    { id: 'open-directory', label: clampStencilText('Open directory', 'cta'), tone: 'outline' },
  ];
  if (canLogSession && data.programs.length > 0) {
    actions.push({
      id: 'log-session',
      label: clampStencilText('Log session', 'cta'),
      tone: 'outline',
    });
  }
  if (data.bodies.doors) {
    actions.push({
      id: 'create-program',
      label: clampStencilText('New program', 'cta'),
      tone: 'primary',
    });
  }
  return actions;
}

function buildSummaryModel(
  data: ProgramsPageData,
  active: ActiveEnrollmentCount | null,
  headerActions: readonly ExpandedAction[],
  handlers?: ExpandedStencilHandlers,
): GraphExplorerModel {
  const totalPrograms = data.programs.length;
  const counts = { active: 0, planning: 0, paused: 0 };
  for (const program of data.programs) counts[statusBucket(program)] += 1;

  const rings = [
    {
      label: 'Active programs',
      pct: totalPrograms > 0 ? Math.round((counts.active / totalPrograms) * 100) : 0,
      valueLabel: String(counts.active),
      ofLabel: `of ${totalPrograms}`,
    },
    {
      label: 'Planning',
      pct: totalPrograms > 0 ? Math.round((counts.planning / totalPrograms) * 100) : 0,
      valueLabel: String(counts.planning),
    },
    {
      label: 'Paused',
      pct: totalPrograms > 0 ? Math.round((counts.paused / totalPrograms) * 100) : 0,
      valueLabel: String(counts.paused),
    },
  ];

  const metrics: ExpandedMetric[] = [
    { label: 'Programs', value: String(totalPrograms) },
    { label: 'Enrolled', value: active ? active.total.toLocaleString('en-US') : 'Pending' },
    {
      label: 'Served (30d)',
      value: data.peopleServed ? data.peopleServed.active_people.toLocaleString('en-US') : 'None',
    },
  ];

  return {
    headline: active ? active.total.toLocaleString('en-US') : 'Pending',
    statusPill: clampStencilText(countOf(totalPrograms, 'program'), 'chip'),
    headerActions,
    handlers,
    zeroLine: ZERO_LINE,
    graph: { kind: 'donut', rings },
    callout: {
      eyebrow: 'Summary view',
      value: active ? active.total.toLocaleString('en-US') : 'Pending',
      note: clampStencilText(
        'Totals only. Individual program rosters and participant names are hidden in summary view.',
        'calloutNote',
      ),
    },
    metrics,
  };
}

export function buildEnrolledExpandedModel(input: EnrolledExpandedInput): GraphExplorerModel {
  const { data, visibility, selectedProgramId, sessionCount, canLogSession, handlers } = input;
  const readState = programsReadState(data);
  const headerActions = buildHeaderActions(data, visibility, canLogSession);

  if (readState.loading || readState.error) {
    return {
      ...readState,
      headerActions,
      handlers,
      zeroLine: ZERO_LINE,
      graph: null,
      callout: { eyebrow: 'People enrolled', value: '0', note: '' },
      metrics: [],
    };
  }

  if (data.programs.length === 0) {
    return {
      statusPill: '0 programs',
      headerActions,
      handlers,
      zeroLine: ZERO_LINE,
      graph: null,
      callout: {
        eyebrow: 'People enrolled',
        value: '0',
        note: clampStencilText('Create a program to track active enrollment.', 'calloutNote'),
      },
      metrics: [],
    };
  }

  const active = validActiveCount(data.activeEnrollment);
  if (visibility === 'summary') {
    return buildSummaryModel(data, active, headerActions, handlers);
  }

  const ranked = data.programs
    .map((program) => ({
      program,
      count: active ? (active.byProgram[program.id] ?? 0) : 0,
      cap: readProgramCapacity(program),
    }))
    .sort((a, b) => b.count - a.count || a.program.name.localeCompare(b.program.name));

  const selected =
    selectedProgramId === 'all'
      ? null
      : (ranked.find((entry) => entry.program.id === selectedProgramId) ?? null);
  const activeLensId = selected ? selected.program.id : 'all';

  const lensChips: ExpandedChip[] = [
    { id: 'all', label: clampStencilText('All programs', 'chip') },
    ...ranked.slice(0, MAX_LENS_PROGRAMS).map((entry) => ({
      id: entry.program.id,
      label: clampStencilText(entry.program.name, 'chip'),
    })),
  ];

  const totalEnrolled = active?.total ?? 0;
  const atCapacityCount = ranked.filter((e) => e.cap !== null && e.count >= e.cap).length;

  const ringSource = selected ? [selected] : ranked.slice(0, MAX_RINGS);
  const rings = ringSource.map((entry) => {
    const denom = entry.cap ?? (totalEnrolled > 0 ? totalEnrolled : 0);
    const pct = denom > 0 ? Math.min(100, Math.round((entry.count / denom) * 100)) : 0;
    return {
      label: clampStencilText(entry.program.name, 'chip'),
      pct,
      valueLabel: active ? entry.count.toLocaleString('en-US') : 'Pending',
      ofLabel: entry.cap
        ? `of ${entry.cap.toLocaleString('en-US')}`
        : active && totalEnrolled > 0
          ? `of ${totalEnrolled.toLocaleString('en-US')}`
          : undefined,
    };
  });

  if (selected && ranked.length > 1) {
    const restCount = Math.max(0, totalEnrolled - selected.count);
    const restPct =
      totalEnrolled > 0 ? Math.min(100, Math.round((restCount / totalEnrolled) * 100)) : 0;
    rings.push({
      label: 'Other programs',
      pct: restPct,
      valueLabel: active ? restCount.toLocaleString('en-US') : 'Pending',
      ofLabel: undefined,
    });
  }

  const calloutCount = selected ? selected.count : totalEnrolled;
  const calloutNote = !active
    ? 'Active enrollment count is pending from the server. Served 30-day counts remain separate.'
    : selected?.cap
      ? `${selected.count.toLocaleString('en-US')} of ${selected.cap.toLocaleString('en-US')} target seats filled.`
      : sessionCount > 0
        ? `${countOf(sessionCount, 'session')} logged this visit.`
        : 'Capacity is not recorded, so active counts stand alone.';

  const metrics: ExpandedMetric[] = [
    { label: 'Programs', value: String(data.programs.length) },
    { label: 'Active', value: active ? totalEnrolled.toLocaleString('en-US') : 'Pending' },
    {
      label: 'Served (30d)',
      value: data.peopleServed ? data.peopleServed.active_people.toLocaleString('en-US') : 'None',
    },
    sessionCount > 0
      ? { label: 'Sessions', value: String(sessionCount) }
      : { label: 'At capacity', value: String(atCapacityCount) },
  ];

  return {
    headline: active ? totalEnrolled.toLocaleString('en-US') : 'Pending',
    statusPill: clampStencilText(countOf(data.programs.length, 'program'), 'chip'),
    lens: { chips: lensChips, activeId: activeLensId },
    headerActions,
    handlers,
    zeroLine: ZERO_LINE,
    graph: { kind: 'donut', rings },
    callout: {
      eyebrow: clampStencilText(selected ? selected.program.name : 'Active enrollment', 'eyebrow'),
      value: active ? calloutCount.toLocaleString('en-US') : 'Pending',
      note: clampStencilText(calloutNote, 'calloutNote'),
    },
    metrics,
  };
}
