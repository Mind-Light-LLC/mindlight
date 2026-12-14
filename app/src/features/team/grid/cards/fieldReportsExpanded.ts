/**
 * Expanded stencil hook for Team's `field-reports` (`action-queue`) card. Reads pending
 * field proposals from `useTeamPageData` and routes accept/reject actions through
 * `fieldProposalReviewApi` with explicit human confirmation.
 */
import { useCallback, useState } from 'react';
import { fieldProposalReviewApi } from '@api';
import {
  clampStencilText,
  type ActionQueueModel,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { plural } from './faceModel';
import { FIELD_REPORTS_EMPTY, FIELD_REPORTS_FAILED } from './fieldReportsFace';

export function useFieldReportsExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useTeamPageData();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const proposals = data.fieldReports ?? [];

  const handleAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (ctx.readOnlyActor || ctx.visibility === 'summary' || !event.itemId || busyId) return;
      const proposal = proposals.find((p) => p.id === event.itemId);
      if (!proposal || !data.nonprofitId) return;
      setBusyId(proposal.id);
      setActionError(null);
      try {
        if (event.actionId === 'accept') {
          const metricName =
            proposal.proposed.observedWhat?.trim() ||
            proposal.proposed.suggestedUnit?.trim() ||
            'People reached';
          const { error } = await fieldProposalReviewApi.accept({
            nonprofitId: data.nonprofitId,
            proposalId: proposal.id,
            metricName,
            ...(proposal.proposed.suggestedValue != null
              ? { metricAchieved: proposal.proposed.suggestedValue }
              : {}),
            ...(proposal.proposed.suggestedUnit
              ? { metricUnit: proposal.proposed.suggestedUnit }
              : {}),
          });
          if (error) setActionError(error.message || 'Could not accept that field report.');
        } else if (event.actionId === 'reject') {
          const { error } = await fieldProposalReviewApi.reject({
            nonprofitId: data.nonprofitId,
            proposalId: proposal.id,
          });
          if (error) setActionError(error.message || 'Could not set aside that field report.');
        }
        data.retry();
        ctx.onDataMutated?.(['field-reports']);
      } catch {
        setActionError('Could not update that field report right now.');
      } finally {
        setBusyId(null);
      }
    },
    [busyId, ctx, data, proposals],
  );

  if (!data.fieldReportsEnabled) {
    return {
      kpis: [],
      rows: [],
      zeroLine: 'Field reports review is not enabled for this workspace.',
    };
  }
  if (data.reads.fieldReports.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: FIELD_REPORTS_EMPTY };
  }
  if (data.reads.fieldReports.state === 'failed' || data.fieldReports === null) {
    return {
      error: data.reads.fieldReports.error ?? FIELD_REPORTS_FAILED,
      kpis: [],
      rows: [],
      zeroLine: FIELD_REPORTS_EMPTY,
    };
  }

  const highConf = proposals.filter((p) => p.confidence === 'high').length;
  const kpis = [
    { label: 'Pending review', value: `${proposals.length}` },
    { label: 'High confidence', value: `${highConf}` },
  ];

  if (ctx.visibility === 'summary') {
    return {
      headline: `${proposals.length}`,
      statusPill: 'Totals only',
      kpis,
      rows: proposals.length
        ? [
            {
              id: 'summary-pending',
              primary: `${proposals.length} pending field ${plural(proposals.length, 'report', 'reports')}`,
              secondary: 'Worker names and message details are hidden at summary visibility.',
              chip: 'Summary',
              amount: `${proposals.length}`,
              actions: [],
            },
          ]
        : [],
      zeroLine: FIELD_REPORTS_EMPTY,
    };
  }

  return {
    headline: `${proposals.length}`,
    statusPill: proposals.length > 0 ? `${proposals.length} waiting` : 'All caught up',
    error: actionError ?? undefined,
    kpis,
    rows: proposals.map((proposal) => {
      const summary = proposal.proposed.summary.trim() || 'Field report awaiting review';
      const safeTitle = clampStencilText(summary, 'rowTitle');
      const worker = proposal.evidence.workerName?.trim() || 'Field worker';
      const valueText =
        proposal.proposed.suggestedValue !== null
          ? `${proposal.proposed.suggestedValue} ${proposal.proposed.suggestedUnit ?? ''}`.trim()
          : 'Text note';
      const isBusy = busyId === proposal.id;
      return {
        id: proposal.id,
        primary: safeTitle,
        secondary: `${worker} · ${proposal.evidence.channel || 'SMS'}`,
        chip: clampStencilText(proposal.confidence || 'unreviewed', 'chip'),
        amount: clampStencilText(valueText, 'chip'),
        actions: [
          {
            id: 'accept',
            label: 'Accept',
            tone: 'primary',
            disabled: isBusy,
            confirm: {
              prompt: `Add "${safeTitle}" to the program record?`,
              confirmLabel: 'Accept report',
            },
          },
          {
            id: 'reject',
            label: 'Set aside',
            tone: 'outline',
            disabled: isBusy,
            confirm: {
              prompt: `Set aside "${safeTitle}" without adding it to the record?`,
              confirmLabel: 'Set aside',
            },
          },
        ],
      };
    }),
    handlers: { onAction: handleAction },
    zeroLine: FIELD_REPORTS_EMPTY,
  };
}
