import type { WorkItemDomainReview } from './reviewApps/reviewAppModel';
import type { StagedField } from './stagedFields';

/**
 * Shapes for the workspace Tasks/Approvals surface.
 *
 * A ledger record is a normalized view over one of two durable sources:
 * a governed `phil_work_items` row (approval spine) or a `phil_jobs` row
 * (server-orchestrated run). Records are only ever built from real rows;
 * there is no demo or simulated path anywhere in this feature.
 */

export type AgentTaskStatus = 'running' | 'needs_approval' | 'done' | 'failed';

export type AgentTaskSource = 'work_item' | 'job';

export type AgentTaskResolution =
  'executed' | 'rejected' | 'cancelled' | 'completed' | 'failed' | null;

/** Visual phase of a homepage orb; derived from the record status, never set by hand. */
export type AgentOrbPhase = 'running' | 'done' | 'failed';

/** Kinetic physical animation emotion expressed by an agent orb. */
export type AgentKineticEmotion =
  'excited' | 'nodding' | 'wobbling' | 'spinning' | 'blooming' | 'idle';

/**
 * Who proposed a work item when it was not Phil: an outside agent connected
 * over MCP with an organization API key. Read from
 * `phil_work_items.approval_route.proposer` (or, for rows staged before that
 * existed, the `mcp.key.<id>` origin string).
 */
export interface AgentTaskProposer {
  kind: 'mcp_key';
  keyId: string;
  /** The name an admin gave the key when creating it. Null when unknown. */
  keyName: string | null;
  /** The person the key acts for (its creator). Null when unknown. */
  actsForUserId: string | null;
  /** The client's SELF-REPORTED name. Never shown as who proposed it. */
  clientLabel: string | null;
}

export interface AgentTaskRecord {
  /** `${source}:${rowId}`, stable and unique across both sources. */
  id: string;
  source: AgentTaskSource;
  sourceRowId: string;
  status: AgentTaskStatus;
  /** Work items carry their own title; jobs get a humanized job_type label. */
  title: string;
  description: string | null;
  /** Current active sub-step or progress detail for hover telemetry. */
  currentStep?: string | null;
  /** Kinetic movement expression based on active execution state. */
  kineticEmotion?: AgentKineticEmotion;
  /** Dashboard tab id resolved from assistant/capability/job keys; `phil` fallback. */
  workspaceTabId: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  resolution: AgentTaskResolution;
  /** Plain failure note for failed jobs (from result.error when present). */
  failureNote: string | null;
  /** Work items only; enables opening the originating conversation later. */
  conversationId: string | null;
  /**
   * Work items only. False when the stored draft no longer resolves to a
   * runnable handler, which makes Approve a guaranteed failure. Jobs are not
   * approved from this surface, so they carry `true` and nothing reads it.
   */
  draftExecutable: boolean;
  /** True when the record awaits approval, the viewer may decide, AND the draft can still run. */
  canDecide: boolean;
  /**
   * True when the viewer may decide but the draft is dead. The row offers a
   * re-draft instead of an approval, because the only honest way to act on a
   * draft that cannot run is to ask for a new one.
   */
  canRedraft: boolean;
  /** Work items only; optimistic-concurrency guard for decline. */
  entityVersion: number | null;
  /**
   * Work items only. The organization's logical clock when the Phil turn that
   * staged this proposal started reading (the org clock,
   * docs/engineering/ADR_ORG_CLOCK.md). Null when unknown. Never rendered as a
   * number; it feeds `changesSinceProposal`.
   */
  observedClock: number | null;
  /**
   * How many events the organization recorded after Phil looked: the org clock
   * at load minus `observedClock`, never negative. Null when either is unknown.
   * Rendered as "n changes since Phil proposed this".
   */
  changesSinceProposal: number | null;
  /**
   * The org clock this record was loaded at, handed back on approve as what the
   * approver's screen reflected. Null when unknown.
   */
  orgClockAtLoad: number | null;
  /**
   * Work items only. Set when an outside agent proposed the row; absent or
   * null means Phil did, and the row renders exactly as it always has.
   */
  proposer?: AgentTaskProposer | null;
  /**
   * Work items only. Domain-specific review mini-app model (verification,
   * proof-locked disbursement, case action, or monitor proposal) parsed from
   * `capability_key` and `draft_action`.
   */
  domainReview?: WorkItemDomainReview | null;
  /**
   * Work items only. The staged values a person may correct in place before
   * approving (`stagedFields.ts`); empty or absent when there are none, and then
   * Edit falls back to revising the proposal with Phil.
   */
  stagedFields?: StagedField[];
}

export interface AgentTaskGroups {
  needsApproval: AgentTaskRecord[];
  running: AgentTaskRecord[];
  /** Done and failed interleaved, most recently resolved first. */
  recent: AgentTaskRecord[];
}

/** Human labels for the workspaces a task can act on. */
export const WORKSPACE_TAB_LABELS: Record<string, string> = {
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  financials: 'Finances',
  campaigns: 'Campaigns',
  phil: 'Phil',
};

export function workspaceLabelForTab(tabId: string): string {
  return WORKSPACE_TAB_LABELS[tabId] ?? 'Phil';
}

/** DOM id of a task row inside the Tasks surface (orb click reveal target). */
export const agentTaskRowDomId = (recordId: string): string => `agent-task-row-${recordId}`;

/** DOM id of the Tasks surface heading (fallback reveal target for the overflow orb). */
export const AGENT_TASKS_HEADING_ID = 'agent-tasks-heading';
