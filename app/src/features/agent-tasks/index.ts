/**
 * Agent Tasks feature: the workspace Tasks/Approvals surface plus the
 * homepage-only agent orb layer. Import only through this barrel.
 */

export { TasksSurface } from './TasksSurface';
export type { TasksSurfaceProps } from './TasksSurface';
export { FocusedWorkItemSheet } from './FocusedWorkItemSheet';
export type { FocusedWorkItemSheetProps } from './FocusedWorkItemSheet';
export { AgentOrbLayer } from './AgentOrbLayer';
export type { AgentOrbLayerProps } from './AgentOrbLayer';
export { useAgentTaskLedger } from './useAgentTaskLedger';
/** `?task=<id>`: one background task's result in a Phil-sized window (cell C5). */
export { TaskResultHost } from './taskResult/TaskResultHost';
export type { TaskResultHostProps } from './taskResult/TaskResultHost';
/** One staged row with its inline decision inside the governed TasksSurface ledger. */
export { TaskRow } from './TaskRow';
export type { TaskRowProps } from './TaskRow';
export type { AgentTaskLedgerState } from './useAgentTaskLedger';
export type {
  AgentOrbPhase,
  AgentTaskGroups,
  AgentTaskRecord,
  AgentTaskResolution,
  AgentTaskSource,
  AgentTaskStatus,
} from './types';
export { agentTaskRowDomId, workspaceLabelForTab } from './types';
