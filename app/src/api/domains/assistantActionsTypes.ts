/**
 * Shared types for assistant action execution (used by handlers, sanitize, and orchestrator).
 */

/**
 * Where a staged draft came from, when the caller can name it TRUTHFULLY.
 *
 * The approval queue shows this to whoever is deciding whether to send. A draft
 * whose author is invisible is the one people stop trusting, and until
 * 2026-08-20 an automation-queued thank-you recorded nothing at all about the
 * rule that produced it: `runDraftThankYou` passed only the recipient, subject
 * and body.
 *
 * Optional on purpose. A caller that cannot name its origin must leave this
 * unset rather than guess, and the queue then falls back to what the work item
 * itself records. Inventing "an automation made this" for a draft nobody can
 * attribute is the exact fabrication `outreachModel.ts` forbids.
 */
export interface AssistantActionOrigin {
  kind: 'automation' | 'chat' | 'manual';
  /** Shown to the approver. Use the thing's own name, verbatim. */
  label: string;
}

export interface AssistantActionAuditContext {
  userId?: string;
  userEmail?: string;
  userName?: string;
  assistantKey?: string;
  /** Links approval drafts to the active Phil thread when present. */
  conversationId?: string | null;
  taskId?: string | null;
  /** Correlates LAM receipts with `phil_assistant_runs`. */
  assistantRunId?: string | null;
  /**
   * The organization's logical clock the deciding screen reflected (the org
   * clock, docs/engineering/ADR_ORG_CLOCK.md). Sent with an approval so the
   * decision records what the approver saw; omitted when unknown.
   */
  observedClock?: number | null;
  /** What produced this draft, when the caller can say so honestly. */
  origin?: AssistantActionOrigin | null;
}

/** From assistant UI / model output. Untrusted — narrow per action inside handlers. */
export type AssistantActionPayload = Record<string, unknown>;

export interface AssistantActionResult {
  success: boolean;
  data: unknown;
  message: string;
  isEmpty?: boolean;
  /** Populated after `executeWorkItem` resolves the originating draft action. */
  executedActionName?: string;
}

export type AssistantActionHandler = (
  payload: AssistantActionPayload,
  nonprofitId: string,
) => Promise<AssistantActionResult>;
