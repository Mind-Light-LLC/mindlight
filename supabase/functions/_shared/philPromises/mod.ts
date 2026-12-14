/**
 * Phil promise ledger (Phil v1, workstreams C1 and C2). Public surface.
 * No `any`, no em dashes.
 */

export type {
  FailedJobIdsLookup,
  PhilPromise,
  PromiseFilter,
  PromiseJobState,
  PromiseRowPatch,
  PromiseRowsClient,
  PromiseStatus,
  PromiseStore,
  RecordPromiseInput,
  RowsResult,
} from './types.ts';
export { PROMISE_STATUSES } from './types.ts';
export { createPromiseStore, DEFAULT_PROMISE_KIND, isContinued, toPromise } from './store.ts';
export { promiseStatusSentence, saidClause } from './statusSentence.ts';
export {
  type OrphanPromiseSweeper,
  promiseIdOf,
  promiseSettlementFor,
  type PromiseLog,
  type PromiseSettlement,
  type PromiseSettler,
  settleJobPromise,
  sweepOrphanedFailedJobPromises,
} from './settle.ts';
export { createSupabasePromiseRows, defaultPromiseStore } from './live.ts';
export {
  findUnbackedStatusSentences,
  jobStatusSentence,
  renderSystemStatusSummary,
  taskRunStatusSentence,
  workItemStatusSentence,
  type JobStatusInput,
  type SystemStatusLine,
  type SystemStatusSourceKind,
  type SystemStatusState,
  type TaskRunStatus,
  type TaskRunStatusInput,
  type UnbackedStatusCheckState,
  type WorkItemStatus,
  type WorkItemStatusInput,
} from './systemStatusSentence.ts';
