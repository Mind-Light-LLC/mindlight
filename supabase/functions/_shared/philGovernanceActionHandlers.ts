/**
 * Governance-only Phil actions (memory CRUD, work items, runs list, runtime, insights).
 * Hosted by `phil-ops` alongside the platform actions (API keys, webhooks, context bundle).
 */
import { governanceEventActions } from './philGovernanceActionHandlers/governanceEvents.ts';
import { memoryCorrectionActions } from './philGovernanceActionHandlers/memoryCorrections.ts';
import { memoryDocumentActions } from './philGovernanceActionHandlers/memoryDocuments.ts';
import { memoryWriteActions } from './philGovernanceActionHandlers/memoryWrites.ts';
import { runAndInsightActions } from './philGovernanceActionHandlers/runsAndInsights.ts';
import { runtimeAndMemoryReadActions } from './philGovernanceActionHandlers/runtimeAndMemoryReads.ts';
import { workItemDecisionActions } from './philGovernanceActionHandlers/workItemDecisions.ts';
import { workItemActions } from './philGovernanceActionHandlers/workItems.ts';

export {
  applyGovernedMemoryUpdate,
  buildMemoryInsertPayload,
  closeMemoryEntryValidity,
  closeMemoryEntryValidityQuery,
  forgetMemoryEntryRow,
} from './philGovernanceActionHandlers/memory.ts';

/**
 * Assembled in the original key order across the focused sub-modules under
 * `philGovernanceActionHandlers/`.
 */
export const philGovernanceActions = {
  ...runtimeAndMemoryReadActions,
  ...memoryDocumentActions,
  ...memoryWriteActions,
  ...memoryCorrectionActions,
  ...governanceEventActions,
  ...workItemActions,
  ...workItemDecisionActions,
  ...runAndInsightActions,
};

export const PHIL_GOVERNANCE_ACTION_KEYS = new Set<string>(Object.keys(philGovernanceActions));

/** @deprecated Use `PHIL_GOVERNANCE_ACTION_KEYS` */
export const isPhilGovernanceAction = (action: string) => PHIL_GOVERNANCE_ACTION_KEYS.has(action);
