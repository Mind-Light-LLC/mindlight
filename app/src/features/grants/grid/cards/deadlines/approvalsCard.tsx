/**
 * The "Waiting for sign-off" card (pages.md `approvals`, fixed 1x1; access.md: the grants
 * group, and sending a grant out needs leadership). Declares the `figure` closed stencil
 * and the `action-queue` expanded stencil, keeping confirmed zero (`0`) and
 * `approvalsViewOnly` intact.
 */
import { ClipboardCheck } from 'lucide-react';
import { defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type {
  CardModule,
  CardState,
  CardViewer,
  FigureModel,
  StencilStatus,
  StencilView,
} from '@features/widgets';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { useGrantsPageData, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { useApprovalsExpandedModel } from './approvalsExpanded';
import { approvalsFace } from './faceModels';

export const approvalsDefinition = defineCard({
  key: 'approvals',
  title: 'Waiting for sign-off',
  page: 'grants',
  group: 'grants',
  size: 'fixed',
});

function useApprovalsState(): CardState {
  const data = useGrantsPageData();
  const face = approvalsFace(data);
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry: data.retry };
  if (face.state === 'empty') {
    return emptyCardState(
      {
        title: 'Nothing waiting for sign-off',
        message: 'Grant drafts a named person still has to approve show up here.',
        action: tabDoor('grants', 'Open Grants'),
      },
      face.sentence,
    );
  }
  return { status: 'ready' };
}

/** Stencil figure model for "Waiting for sign-off" (redacts titles at summary visibility). */
export function approvalsFigureModel(
  input: Pick<GrantsPageData, 'applications' | 'reads' | 'viewer'>,
  view: StencilView,
): FigureModel {
  const face = approvalsFace(input);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'drafts', zero: true },
      line: 'Nothing is waiting for sign-off.',
    };
  }
  const count = face.figure.value;
  const countDisplay = Math.max(0, Math.round(count)).toLocaleString('en-US');
  const status: StencilStatus = face.needsPerson
    ? { label: 'Ready for your review', tone: 'warn' }
    : face.viewOnly && count > 0
      ? { label: 'View only', tone: 'quiet' }
      : { label: 'All clear', tone: 'ok' };
  const line =
    view.visibility === 'summary' && !face.viewOnly && count > 0
      ? count === 1
        ? '1 draft is ready to review.'
        : `${countDisplay} drafts are ready to review.`
      : face.line;
  return {
    value: { display: countDisplay, unit: face.figure.unit, zero: count === 0 },
    status,
    line,
  };
}

function useApprovalsFigure(view: StencilView): FigureModel {
  return approvalsFigureModel(useGrantsPageData(), view);
}

/**
 * Who can act, when this viewer cannot: the same leadership rule `canSignOff` applies
 * through `isAdminOrFounder`, read from the viewer's role so the frame and the face agree.
 */
export function approvalsViewOnly(viewer: CardViewer): string | null {
  return viewer.tier === 0 || isDashboardLeadershipRole(viewer.role) ? null : 'Leadership';
}

export const approvalsCard: CardModule = {
  card: approvalsDefinition,
  icon: ClipboardCheck,
  popup: {
    size: 'wide',
    sentence: 'Drafts Phil wrote that wait for a person to sign them off.',
    source: 'From each application, as recorded on the Grants page.',
  },
  useCardState: useApprovalsState,
  stencil: { kind: 'figure', useModel: useApprovalsFigure },
  expanded: { kind: 'action-queue', shape: 'compact', useModel: useApprovalsExpandedModel },
  viewOnly: approvalsViewOnly,
};
