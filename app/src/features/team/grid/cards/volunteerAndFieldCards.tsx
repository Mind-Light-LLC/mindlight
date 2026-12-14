/**
 * Team card modules for `volunteers` (`figure` -> `dossier-split`), `opportunities`
 * (`setup` -> `creator-studio`), and `field-reports` (`actions` -> `action-queue`),
 * preserving DR-006 (`unknown != 0`) across unread rosters and gated field report queues.
 */
import { Radio, Sparkles, UserPlus } from 'lucide-react';
import {
  cardSize,
  type ActionsModel,
  type CardModule,
  type CardState,
  type FigureModel,
  type SetupModel,
  type StencilView,
} from '@features/widgets';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { teamCard, useTeamPageDoors } from './coreCards';
import { useFieldReportsExpandedModel } from './fieldReportsExpanded';
import { fieldReportsActionsModel } from './fieldReportsFace';
import { useOpportunitiesExpandedModel } from './opportunitiesExpanded';
import { opportunitiesSetupModel } from './opportunitiesFace';
import { useVolunteersExpandedModel } from './volunteersExpanded';
import { volunteersFigureModel } from './volunteersFace';
export { volunteersDoorSummary, type VolunteersDoorSummary } from './volunteersFace';

const one = cardSize(1, 1);
const wide = cardSize(2, 1);

function useVolunteersFigure(view: StencilView): FigureModel {
  return volunteersFigureModel(useTeamPageData().team, view);
}

export const VOLUNTEERS_CARD: CardModule = {
  card: teamCard('volunteers', 'Volunteers', wide),
  icon: UserPlus,
  popup: {
    size: 'full',
    sentence: 'Community volunteer roster, workspace volunteer seats, and recorded hours.',
    source: 'From volunteer records and workspace seats.',
  },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'figure', useModel: useVolunteersFigure },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useVolunteersExpandedModel },
};

function useOpportunitiesSetup(view: StencilView): SetupModel {
  const doors = useTeamPageDoors();
  const run = () => {
    if (doors.onOpenCard) {
      doors.onOpenCard('opportunities');
    } else {
      doors.onNavigateTab('team:vol-opportunities');
    }
  };
  return opportunitiesSetupModel(view, run);
}

export const OPPORTUNITIES_CARD: CardModule = {
  card: teamCard('opportunities', 'Opportunities', one),
  icon: Sparkles,
  popup: {
    size: 'full',
    sentence: 'Volunteer roles, shifts, and your public volunteer sign-up link.',
    source: 'From volunteer opportunities.',
  },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'setup', useModel: useOpportunitiesSetup },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useOpportunitiesExpandedModel },
};

function useFieldReportsState(): CardState {
  const data = useTeamPageData();
  if (!data.fieldReportsEnabled) {
    return { status: 'not-connected', source: 'Field reports', action: null };
  }
  if (data.reads.fieldReports.state === 'loading') return { status: 'loading' };
  if (data.reads.fieldReports.state === 'failed' || data.fieldReports === null) {
    return { status: 'error', retry: data.retry };
  }
  return { status: 'ready' };
}

function useFieldReportsActions(view: StencilView): ActionsModel {
  const data = useTeamPageData();
  return fieldReportsActionsModel(data.fieldReports, data.reads.fieldReports, view);
}

export const FIELD_REPORTS_CARD: CardModule = {
  card: teamCard('field-reports', 'Field reports', one),
  icon: Radio,
  popup: {
    size: 'wide',
    sentence: 'Outcomes texted in from the field, waiting for review before entering the record.',
    source: 'From pending field report proposals.',
  },
  useCardState: useFieldReportsState,
  stencil: { kind: 'actions', useModel: useFieldReportsActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useFieldReportsExpandedModel },
};
