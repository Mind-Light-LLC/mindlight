/**
 * Pure stencil model for `field-reports` (`actions` stencil).
 * Driven by the gated `fieldProposalReviewApi.listPending` read in `TeamPageDataProvider`,
 * so `0` is rendered only after a successful read confirms zero pending proposals (DR-006).
 */
import type { FieldProposal } from '@api';
import type { ActionsModel, StencilView } from '@features/widgets';
import type { TeamRead } from '../data/teamPageData';
import { plural } from './faceModel';

export const FIELD_REPORTS_FAILED = 'Could not load field reports.';
export const FIELD_REPORTS_EMPTY = 'No pending field reports waiting for review.';

/** Stencil model for `field-reports` (`actions`). Withholds names and notes at summary visibility. */
export function fieldReportsActionsModel(
  proposals: readonly FieldProposal[] | null,
  read: TeamRead,
  view: StencilView,
): ActionsModel {
  if (read.state !== 'ready' || proposals === null) {
    return {
      total: 0,
      unit: 'reports to review',
      items: [],
      zeroLine: read.state === 'failed' ? FIELD_REPORTS_FAILED : 'Loading pending field reports.',
    };
  }
  const total = proposals.length;
  return {
    total,
    unit: plural(total, 'report to review', 'reports to review'),
    items:
      view.visibility === 'summary'
        ? []
        : proposals.map((proposal) => ({
            id: proposal.id,
            title: proposal.proposed.summary.trim() || 'Field report awaiting review',
            detail: proposal.evidence.workerName?.trim() || 'From the field',
            status: { label: 'Needs review', tone: 'warn' as const },
          })),
    zeroLine: FIELD_REPORTS_EMPTY,
    action: total > 0 ? { label: 'Review queue' } : undefined,
  };
}
