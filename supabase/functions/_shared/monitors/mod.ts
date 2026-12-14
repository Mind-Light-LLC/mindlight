/**
 * Parameterized tenant monitors (`phil_monitors`): public barrel (Edge / Deno).
 * Zero `any`, zero `eval`, zero dashes.
 */

export {
  MONITOR_LEAF_OPERATORS,
  MONITOR_SOURCE_STREAMS,
  MONITOR_STATUSES,
  type MonitorAllPredicate,
  type MonitorAnyPredicate,
  type MonitorEventEnvelope,
  type MonitorLeafOperator,
  type MonitorLeafPredicate,
  type MonitorPredicate,
  type MonitorScalar,
  type MonitorSourceStream,
  type MonitorSpecInput,
  type MonitorStatus,
  type MonitorTaskLevel,
  type MonitorValidationIssue,
  type ParseMonitorSpecResult,
  type PhilMonitorRow,
  type PlannedMonitorRun,
  type ValidatedMonitorSpec,
} from './types.ts';

export {
  ALLOWED_MONITOR_FIELDS_BY_STREAM,
  DEFAULT_MONITOR_COALESCE_WINDOW_SECONDS,
  isAllowedMonitorField,
  isMonitorActiveAt,
  isMonitorExpiredAt,
  MAX_DAYS_UNTIL_WINDOW,
  MAX_MONITOR_COALESCE_WINDOW_SECONDS,
  MAX_MONITOR_IN_VALUES,
  MAX_MONITOR_PREDICATE_DEPTH,
  MAX_MONITOR_PREDICATE_LEAVES,
  MIN_MONITOR_COALESCE_WINDOW_SECONDS,
  parseMonitorSpec,
  partitionMonitorsAt,
  validateMonitorPredicate,
} from './schema.ts';

export {
  evaluateMonitor,
  evaluateMonitorPredicate,
  extractSenderDomain,
  inferMonitorSourceStream,
  matchesMonitorSourceStream,
} from './evaluator.ts';

export {
  buildMonitorRunPayload,
  DEFAULT_MONITOR_STALE_EVENT_MS,
  monitorImmediateKey,
  type MonitorRunPlan,
  monitorWindowBounds,
  type MonitorWindowBounds,
  monitorWindowKey,
  planMonitorRuns,
  type PlanMonitorRunsOptions,
} from './coalesce.ts';

export {
  buildRetireMonitorProposal,
  buildStageMonitorProposal,
  deterministicMonitorUuid,
  isExternalSendAction,
  type MonitorActorStanding,
  type MonitorPriority,
  type MonitorSeatStatus,
  type MonitorWorkItemProposal,
  type RetireMonitorProposalInput,
  type RetireMonitorProposalResult,
  type StageMonitorProposalInput,
  type StageMonitorProposalResult,
} from './stageMonitor.ts';
