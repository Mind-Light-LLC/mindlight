/**
 * Programs without a lead (`openings`, PG-08): fixed at 1x1 (pages.md, questions.md
 * Programs #3). Declares `stencil: { kind: 'figure', useModel: useOpeningsFigure }`
 * backed by `openingsFigureModel` and `expanded: { kind: 'creator-studio', shape: 'wide' }`
 * backed by `buildOpeningsExpandedModel`.
 *
 * Access contract (access.md):
 * - Group: `programs` (tiers 0 to 4 full, tiers 5 and 6 own program).
 * - Summary face: `hasSummaryFace: true`, drawn from counts alone with no personal names.
 * - Action classes: Look (open card); Tidy the record (assign lead via `programsApi.update`,
 *   draft handoff brief in Side Portal, or open the program sheet).
 */
import { useState } from 'react';
import { UserCheck } from 'lucide-react';
import { programsApi } from '@api';
import { defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  CreatorStudioModel,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  FigureModel,
} from '@features/widgets';
import { rosterMemberName, type RosterMember } from '../../../utils/programStaff';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import {
  buildOpeningsExpandedModel,
  resolveOpeningsSelection,
  type OpeningsLens,
} from './openingsExpanded';
import { openingsFace, openingsFigureModel } from './openingsFace';
import { launchLeadHandoffDraft, mergeAssignedStaffIds } from './workspacesWorkbenchModel';

function useOpeningsState(): CardState {
  const data = useProgramsPageData();
  const doors = data.bodies?.doors;
  const create =
    data.programs.length === 0 && doors
      ? { label: 'Create a program', onClick: doors.onCreate }
      : undefined;
  return faceState(openingsFace(data, '1x1'), data.retry, create);
}

function useOpeningsFigure(): FigureModel {
  return openingsFigureModel(useProgramsPageData());
}

function useOpeningsExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useProgramsPageData();
  const [lens, setLens] = useState<OpeningsLens>('needs_lead');
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
    ctx.initialFilter?.item ?? null,
  );
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [optimisticLeads, setOptimisticLeads] = useState<Record<string, RosterMember>>({});
  const [saving, setSaving] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const selection = resolveOpeningsSelection(
    data,
    lens,
    selectedProgramId,
    selectedSeatId,
    optimisticLeads,
  );

  const onSelectChip = (event: ExpandedChipEvent) => {
    setStatusNote(null);
    if (event.groupId === 'lens') {
      setLens(event.chipId === 'all' ? 'all' : 'needs_lead');
      return;
    }
    if (event.groupId === 'program') {
      setSelectedProgramId(event.chipId);
      return;
    }
    if (event.groupId === 'seat') {
      setSelectedSeatId(event.chipId);
    }
  };

  const onAction = async (event: ExpandedActionEvent) => {
    if (event.actionId === 'open-templates') {
      ctx.open('templates');
      return;
    }
    const program = selection.selectedProgram;
    if (!program) return;

    if (event.actionId === 'edit-program') {
      data.bodies?.doors?.onEdit(program);
      return;
    }
    if (event.actionId === 'handoff-brief') {
      launchLeadHandoffDraft(
        data,
        program,
        selection.effectiveLeadName,
        selection.effectiveLeadTitle,
        selection.selectedSeat,
        ctx.collapse,
      );
      return;
    }
    if (event.actionId === 'assign-lead' && selection.selectedSeat) {
      const seat = selection.selectedSeat;
      const seatName = rosterMemberName(seat);
      setSaving(true);
      setStatusNote(null);
      try {
        const nextStaff = mergeAssignedStaffIds(program.assigned_staff, seat.id);
        const res = await programsApi.update(data.nonprofitId, program.id, {
          lead_team_member_id: seat.id,
          assigned_staff: nextStaff,
        });
        if (res?.error) {
          setStatusNote(`Could not assign ${seatName} to ${program.name}.`);
          return;
        }
        setOptimisticLeads((prev) => ({ ...prev, [program.id]: seat }));
        setStatusNote(`Assigned ${seatName} as Program Lead for ${program.name}.`);
        data.retry();
        ctx.onDataMutated?.(['openings', 'directory']);
      } catch {
        setStatusNote(`Could not assign ${seatName} to ${program.name}.`);
      } finally {
        setSaving(false);
      }
    }
  };

  return buildOpeningsExpandedModel({
    data,
    visibility: ctx.visibility,
    lens,
    selectedProgramId,
    selectedSeatId,
    optimisticLeads,
    saving,
    statusNote,
    handlers: { onSelectChip, onAction },
  });
}

export const openingsCard: CardModule = {
  card: defineCard({
    key: 'openings',
    title: 'Programs without a lead',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: 'fixed',
  }),
  icon: UserCheck,
  popup: {
    size: 'full',
    sentence: 'Programs with no lead named on the team. Edit a program here to assign a lead.',
    source: 'From your program records and your team list. Open roles and places are not recorded.',
  },
  useCardState: useOpeningsState,
  stencil: { kind: 'figure', useModel: useOpeningsFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useOpeningsExpanded },
};
