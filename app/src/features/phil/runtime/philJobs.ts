import { getPhilModeLabel } from './philModes';
import type { TacticalAgentParams } from '../../../api/domains/intelligencePhilTypes';

/** Row payload written by the web app when enqueueing a tactical Phil job. */
export type PhilJobPayloadV1 = {
  version: 1;
  tacticalParams: TacticalAgentParams;
  displayJobId: string;
  userMessage: string;
  modeKey: string;
  threadWorkspaceLabel?: string | null;
};

/** Row result written by `phil-job-runner` (and errors). */
export type PhilJobResultV1 =
  | {
      version: 1;
      tacticalData: unknown;
    }
  | {
      version: 1;
      errorMessage: string;
    };

export type PhilJobStatus = 'pending' | 'processing' | 'completed' | 'failed';

const normalizeText = (value: string | null | undefined, limit = 120) => {
  const clean = String(value || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return '';
  if (clean.length <= limit) return clean;
  return `${clean.slice(0, limit - 1).trim()}...`;
};

const normalizeTraceLabel = (entry: any) =>
  entry?.detail ||
  entry?.label ||
  entry?.title ||
  entry?.step ||
  entry?.name ||
  entry?.summary ||
  null;

const formatMetricValue = (metric: any) => {
  if (!metric) return null;
  if (metric.unit === 'usd') return `$${Number(metric.value || 0).toLocaleString()}`;
  if (metric.unit === 'percent') return `${metric.value}%`;
  return `${metric.value} ${metric.unit || ''}`.trim();
};

export const buildCompletedUiJobs = ({
  assistantRunId,
  taskStateId,
  jobId,
  jobLabel,
  prompt,
  modeKey,
  sourceTab,
  sourceAction,
  workflowTrace = [],
  calculationResults = [],
  missingData = [],
  draftAction = null,
  dataSources = [],
  sourceMode = 'internal_only',
  evaluation = null,
  evidenceBundle = null,
  toolTrace = [],
  researchTrace = [],
  phaseSummary = [],
}: Record<string, any>) => {
  const checkedItems = [
    evaluation?.status
      ? `Evaluator status: ${String(evaluation.status).replace(/_/g, ' ')}.`
      : null,
    sourceMode === 'internal_then_research'
      ? 'Escalated to OpenResearch after internal verification.'
      : 'Stayed on verified internal data only.',
    ...workflowTrace
      .map((entry: any) => normalizeTraceLabel(entry))
      .filter(Boolean)
      .slice(0, 4),
  ]
    .filter(Boolean)
    .slice(0, 5);

  const calculationItems = calculationResults
    .filter((metric: any) => metric?.verified)
    .slice(0, 5)
    .map((metric: any) => `${metric.label || metric.metricKey}: ${formatMetricValue(metric)}`);

  const toolsUsed = (toolTrace.length > 0 ? toolTrace : dataSources)
    .map(
      (source: any) =>
        source?.label || source?.name || source?.pack || source?.type || source?.toolId,
    )
    .filter(Boolean)
    .slice(0, 5);

  const actionItems = [
    evaluation?.recommendedNextState
      ? `Next state: ${String(evaluation.recommendedNextState).replace(/_/g, ' ')}.`
      : null,
    draftAction ? `Prepared ${draftAction.title || 'a draft action'} for approval.` : null,
    ...workflowTrace
      .filter((entry: any) => entry?.stage === 'policy_and_approval')
      .map((entry: any) => normalizeTraceLabel(entry))
      .filter(Boolean)
      .slice(0, 1),
  ]
    .filter(Boolean)
    .slice(0, 3);

  const missingItems = [
    ...(evaluation?.blockers || []),
    ...(evaluation?.missingEvidence || []),
    ...missingData.map((item: any) => item?.message || item).filter(Boolean),
  ]
    .filter(Boolean)
    .slice(0, 4);

  const researchItems = (researchTrace || [])
    .map((entry: any) =>
      entry?.citationsFound > 0
        ? `${entry.toolId}: ${entry.citationsFound} citation${entry.citationsFound === 1 ? '' : 's'}`
        : null,
    )
    .filter(Boolean)
    .slice(0, 2);

  const evidenceItems = (evidenceBundle?.claims || []).slice(0, 2);
  const phaseItems = (phaseSummary || [])
    .map((phase: any) => {
      const rejectReason =
        Array.isArray(phase?.rejectReasons) && phase.rejectReasons.length > 0
          ? ` — ${phase.rejectReasons[0]}`
          : '';
      return `${phase.phase}: ${phase.status}, ${Math.round(Number(phase.confidence || 0) * 100)}% confidence, ${Number(phase.sourceCount || 0)} sources${rejectReason}`;
    })
    .slice(0, 3);

  return [
    {
      jobId: assistantRunId || jobId || taskStateId || `job-${Date.now()}`,
      title: jobLabel || sourceAction || `Phil • ${getPhilModeLabel(modeKey)}`,
      status:
        draftAction || evaluation?.status === 'ready_for_approval'
          ? 'awaiting_approval'
          : missingItems.length > 0 ||
              evaluation?.status === 'insufficient_verified_data' ||
              evaluation?.status === 'needs_verified_inputs' ||
              evaluation?.status === 'provisional'
            ? 'partial'
            : 'completed',
      phase: draftAction ? 'approval' : 'complete',
      steps: workflowTrace.map((entry: any) => ({
        label: normalizeTraceLabel(entry),
        status: entry?.status || 'completed',
      })),
      toolsUsed,
      calculationKeys: calculationResults
        .filter((metric: any) => metric?.verified)
        .map((metric: any) => metric.metricKey || metric.label)
        .filter(Boolean)
        .slice(0, 6),
      approvalRequired: Boolean(draftAction?.requiresApproval),
      relatedWorkItemId: draftAction?.id || null,
      sourceTab: sourceTab || modeKey || 'phil',
      modeKey: modeKey || sourceTab || 'phil',
      requestSummary: normalizeText(prompt, 140),
      checkedItems: [...checkedItems, ...researchItems].slice(0, 5),
      calculationItems,
      actionItems: [...actionItems, ...evidenceItems].slice(0, 4),
      missingItems,
      phaseItems,
      phaseSummary: Array.isArray(phaseSummary) ? phaseSummary : [],
    },
  ];
};
