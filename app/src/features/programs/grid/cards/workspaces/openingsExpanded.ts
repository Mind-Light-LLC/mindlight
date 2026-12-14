/**
 * Pure expanded model builder for Programs without a lead (`openings`, creator-studio).
 * Selects a program and a team seat to assign a lead via `programsApi.update`, or drafts
 * a grounded Lead Handoff Brief in the Side Portal. At summary visibility, exposes only
 * aggregate counts with no person names or program notes.
 */
import {
  clampStencilText,
  type CreatorStudioModel,
  type ExpandedAction,
  type ExpandedStencilHandlers,
} from '@features/widgets';
import {
  resolveProgramStaffing,
  rosterMemberName,
  type RosterMember,
} from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { countOf, programsReadState, wholeDollars } from '../expandedModelState';

export type OpeningsLens = 'needs_lead' | 'all';

export interface OpeningsExpandedInput {
  data: ProgramsPageData;
  visibility: 'full' | 'summary';
  lens: OpeningsLens;
  selectedProgramId: string | null;
  selectedSeatId: string | null;
  optimisticLeads: Readonly<Record<string, RosterMember>>;
  saving: boolean;
  statusNote: string | null;
  handlers: ExpandedStencilHandlers;
}

export interface ResolvedOpeningsSelection {
  visiblePrograms: ProgramsPageProgram[];
  selectedProgram: ProgramsPageProgram | null;
  selectedSeat: RosterMember | null;
  effectiveLeadName: string | null;
  effectiveLeadTitle: string;
  unledCount: number;
}

function hasEffectiveLead(
  program: ProgramsPageProgram,
  roster: RosterMember[],
  optimisticLeads: Readonly<Record<string, RosterMember>>,
): boolean {
  if (optimisticLeads[program.id]) return true;
  return resolveProgramStaffing(program, roster).lead !== null;
}

/** Resolves the active program, candidate seat, and lead state for the studio. */
export function resolveOpeningsSelection(
  data: ProgramsPageData,
  lens: OpeningsLens,
  selectedProgramId: string | null,
  selectedSeatId: string | null,
  optimisticLeads: Readonly<Record<string, RosterMember>>,
): ResolvedOpeningsSelection {
  const unledPrograms =
    data.roster.length > 0
      ? data.programs.filter((p) => !hasEffectiveLead(p, data.roster, optimisticLeads))
      : data.programs;
  const unledCount = data.roster.length > 0 ? unledPrograms.length : 0;
  const visiblePrograms =
    lens === 'needs_lead' && unledPrograms.length > 0 ? unledPrograms : data.programs;
  const selectedProgram =
    visiblePrograms.find((p) => p.id === selectedProgramId) ?? visiblePrograms[0] ?? null;
  const selectedSeat =
    data.roster.find((seat) => seat.id === selectedSeatId) ?? data.roster[0] ?? null;

  let effectiveLeadName: string | null = null;
  let effectiveLeadTitle = '';
  if (selectedProgram) {
    const optimistic = optimisticLeads[selectedProgram.id] ?? null;
    if (optimistic) {
      effectiveLeadName = rosterMemberName(optimistic);
      effectiveLeadTitle = optimistic.job_title?.trim() || optimistic.role?.trim() || '';
    } else {
      const staffing = resolveProgramStaffing(selectedProgram, data.roster);
      effectiveLeadName = staffing.lead?.name ?? null;
      effectiveLeadTitle = staffing.lead?.title ?? '';
    }
  }

  return {
    visiblePrograms,
    selectedProgram,
    selectedSeat,
    effectiveLeadName,
    effectiveLeadTitle,
    unledCount,
  };
}

/** Builds the `creator-studio` model for `openingsCard`. */
export function buildOpeningsExpandedModel(input: OpeningsExpandedInput): CreatorStudioModel {
  const { data, visibility, lens, saving, statusNote, handlers } = input;
  const read = programsReadState(data);
  const zeroLine = 'No programs yet. Create a program first to assign a lead.';

  if (read.loading || read.error || data.programs.length === 0) {
    return {
      ...read,
      zeroLine,
      fields: [],
      preview: { tag: 'Staffing', title: 'Programs without a lead', subtitle: zeroLine, facts: [] },
      actions: [],
      handlers,
    };
  }

  const sel = resolveOpeningsSelection(
    data,
    lens,
    input.selectedProgramId,
    input.selectedSeatId,
    input.optimisticLeads,
  );
  const rosterKnown = data.roster.length > 0;
  const ledCount = rosterKnown ? data.programs.length - sel.unledCount : 0;
  const headline = rosterKnown ? String(sel.unledCount) : String(data.programs.length);
  const statusPill = clampStencilText(
    rosterKnown ? countOf(data.roster.length, 'team seat') : 'Team list loading',
    'chip',
  );

  if (visibility === 'summary') {
    return {
      headline,
      statusPill,
      zeroLine,
      fields: [
        {
          id: 'scope',
          label: clampStencilText('Staffing summary', 'eyebrow'),
          options: [{ id: 'totals', label: clampStencilText('Totals only', 'chip') }],
          activeId: 'totals',
        },
      ],
      preview: {
        tag: clampStencilText('Summary', 'chip'),
        title: clampStencilText(
          rosterKnown
            ? countOf(sel.unledCount, 'program without a lead', 'programs without a lead')
            : countOf(data.programs.length, 'program on record', 'programs on record'),
          'rowTitle',
        ),
        subtitle: clampStencilText(
          rosterKnown
            ? 'Summary view shows staffing counts only without person names.'
            : 'Team list is not available yet, so leads cannot be checked.',
          'calloutNote',
        ),
        facts: [
          { label: 'Total programs', value: String(data.programs.length) },
          { label: 'With a lead', value: rosterKnown ? String(ledCount) : 'Pending' },
          { label: 'Without a lead', value: rosterKnown ? String(sel.unledCount) : 'Pending' },
          { label: 'Team seats', value: String(data.roster.length) },
        ],
      },
      actions: [],
      handlers,
    };
  }

  const program = sel.selectedProgram ?? data.programs[0];
  const staffing = resolveProgramStaffing(program, data.roster);
  const fin = data.financials[program.id];
  const statusLabel = (program.status ?? 'active').replace(/[_-]+/g, ' ');
  const seatName = sel.selectedSeat ? rosterMemberName(sel.selectedSeat) : null;

  const fields: CreatorStudioModel['fields'] = [
    {
      id: 'program',
      label: clampStencilText('Program', 'eyebrow'),
      options: sel.visiblePrograms.slice(0, 8).map((p) => ({
        id: p.id,
        label: clampStencilText(p.name, 'chip'),
      })),
      activeId: program.id,
    },
    ...(data.roster.length > 0
      ? [
          {
            id: 'seat',
            label: clampStencilText('Assign lead', 'eyebrow'),
            options: data.roster.slice(0, 8).map((seat) => ({
              id: seat.id,
              label: clampStencilText(rosterMemberName(seat), 'chip'),
            })),
            activeId: sel.selectedSeat?.id ?? '',
          },
        ]
      : []),
  ];

  const actions: ExpandedAction[] = [
    {
      id: 'assign-lead',
      label: clampStencilText(saving ? 'Assigning...' : 'Assign lead', 'cta'),
      tone: 'primary',
      disabled: saving || !sel.selectedSeat,
      confirm: sel.selectedSeat
        ? {
            prompt: clampStencilText(
              `Assign ${seatName} as Program Lead for ${program.name}?`,
              'calloutNote',
            ),
            confirmLabel: clampStencilText('Assign lead', 'cta'),
          }
        : undefined,
    },
    {
      id: 'handoff-brief',
      label: clampStencilText('Draft handoff brief', 'cta'),
      tone: 'outline',
    },
  ];

  const headerActions: ExpandedAction[] = [
    ...(data.bodies?.doors
      ? [
          {
            id: 'edit-program',
            label: clampStencilText('Edit program', 'cta'),
            tone: 'outline' as const,
          },
        ]
      : []),
    { id: 'open-templates', label: clampStencilText('Templates', 'cta'), tone: 'quiet' },
  ];

  const subtitleText =
    statusNote ??
    (sel.effectiveLeadName
      ? `Lead on record: ${sel.effectiveLeadName}${sel.effectiveLeadTitle ? ` (${sel.effectiveLeadTitle})` : ''}.`
      : 'No lead named on the team. Choose a seat to assign one.');

  return {
    headline,
    statusPill,
    zeroLine,
    lens: {
      chips: [
        { id: 'needs_lead', label: clampStencilText('Needs lead', 'chip') },
        { id: 'all', label: clampStencilText(`All (${data.programs.length})`, 'chip') },
      ],
      activeId: lens,
    },
    headerActions,
    fields,
    preview: {
      tag: clampStencilText(sel.effectiveLeadName ? 'Lead named' : 'Needs lead', 'chip'),
      title: clampStencilText(program.name, 'rowTitle'),
      subtitle: clampStencilText(subtitleText, 'calloutNote'),
      facts: [
        {
          label: 'Current lead',
          value: clampStencilText(sel.effectiveLeadName ?? 'Unassigned', 'rowTitle'),
        },
        {
          label: 'Assigned team',
          value: countOf(
            Math.max(staffing.members.length, sel.effectiveLeadName ? 1 : 0),
            'member',
          ),
        },
        { label: 'Status', value: clampStencilText(statusLabel, 'chip') },
        {
          label: 'Budget',
          value: typeof fin?.budget === 'number' ? wholeDollars(fin.budget) : 'Not set',
        },
      ],
    },
    actions,
    handlers,
  };
}
