import type { AssistantActionAuditContext } from '@api/domains/assistantActionsTypes';
import type {
  PhilApproveStagedWriteParams,
  PhilApproveWriteOutcome,
} from '@api/domains/intelligence/philApprovedWriteActions';

/** One approval request for a staged write; the workspace is bound by the host. */
export type ApproveWriteRequest = Omit<PhilApproveStagedWriteParams, 'nonprofitId'>;

/** Client-side execution context for {@link runTaskActionsLive}. */
export type TaskActionRunnerDeps = {
  nonprofitId: string;
  auditContext: AssistantActionAuditContext;
  /** Dashboard tab switch - typically {@link dispatchDashboardTabNavigation}. */
  navigate: (modeKey: string, label?: string) => void;
  /** When set, blocks navigate targets outside volunteer/staff allowlists. */
  canNavigate?: (modeKey: string) => boolean;
  /** Optional: launch an allowlisted modal/UI target (`LAM_OPEN_MODAL_TARGETS`). */
  openModal?: (
    target: string,
    args: Record<string, unknown>,
    intent?: string,
  ) => boolean | void | Promise<boolean | void>;
  /** Optional: summarize recent transcript for `fetch_context` / conversation_summary. */
  fetchConversationSummary?: (opts: { maxChars?: number }) => Promise<string>;
  /** Optional: workspace snapshot for `fetch_context` / navigation_context. */
  fetchNavigationContext?: () => Promise<Record<string, unknown>>;
  /**
   * Optional, dark behind `phil.action_receipts`: commits an APPROVED staged write
   * through `approve-staged-write`. Absent (flag off), every write stays blocked
   * exactly as before. The runner calls it only in `apply_plan` with an explicit
   * user confirmation, for a `commits_on_approve` step the server can approve.
   */
  approveWrite?: (request: ApproveWriteRequest) => Promise<PhilApproveWriteOutcome>;
};

/**
 * What an approved write did, kept on the step receipt so the chat can show it.
 * `committed` carries the server's receipt; `refused` keeps the server's own words.
 */
export type LamApprovedWriteResult =
  | {
      outcome: 'committed';
      writeAction: string;
      /** What was created, from the approved payload ("Untitled Event" when blank). */
      title: string;
      recordId: string;
      recordLink: string;
      auditId: string;
      auditRecordId: string;
      /** Server clock, ISO. Display only; the server owns the window. */
      undoUntil: string;
    }
  | { outcome: 'refused'; writeAction: string; reason: string; message: string };

export type LamStepReceiptStatus = 'ok' | 'skipped' | 'blocked' | 'error';

export type LamStepReceiptV2 = {
  stepIndex: number;
  actionKind: string;
  target: string;
  status: LamStepReceiptStatus;
  detail?: string;
  durationMs?: number;
  /** Set only on a step that went to `approve-staged-write`. */
  approvedWrite?: LamApprovedWriteResult;
};

export type LamExecutionReceiptV2 = {
  v: 2;
  dryRun: boolean;
  /** `navigate_only` is the unflagged floor. @see RunTaskActionsLiveMode */
  mode: 'apply_plan' | 'auto_safe_only' | 'navigate_only';
  startedAt: string;
  finishedAt: string;
  steps: LamStepReceiptV2[];
};
