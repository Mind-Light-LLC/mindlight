import { intelligenceApi } from '@api';
import type { PhilApproveWriteOutcome } from '@api/domains/intelligence/philApprovedWriteActions';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { useCallback, useRef } from 'react';
import {
  isPhilLamExecuteAutoSafeEnabled,
  isPhilLamExecuteEnabled,
} from '../constants/philLamFlags';
import { navigateTargetRoot } from '../lam/catalog/targets/navigation';
import { runTaskActionsLive } from '../lam/executor/runTaskActionsLive';
import type {
  ApproveWriteRequest,
  LamExecutionReceiptV2,
  TaskActionRunnerDeps,
} from '../lam/executor/taskActionRunnerDeps';
import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';
import type { PhilMessage } from '../types';

type RunnerIdentity = {
  nonprofitId: string | null | undefined;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  conversationId: string | null;
  messages: PhilMessage[];
};

function buildConversationSummary(messages: PhilMessage[], maxChars?: number): string {
  const tail = messages.slice(-48);
  const cap =
    typeof maxChars === 'number' && Number.isFinite(maxChars)
      ? Math.min(Math.max(0, maxChars), 24_000)
      : 12_000;
  let text = tail
    .map((m) => {
      const body = typeof m.content === 'string' ? m.content : '';
      return `${m.role}: ${body}`;
    })
    .join('\n');
  if (text.length > cap) text = text.slice(text.length - cap);
  return text;
}

export function useLamTaskActionRunner(identity: RunnerIdentity): {
  buildDeps: (
    assistantRunId: string | null,
    taskStateId: string | null,
  ) => TaskActionRunnerDeps | null;
  runApplyPlan: (
    taskActions: unknown[],
    assistantRunId: string | null,
    taskStateId: string | null,
  ) => Promise<LamExecutionReceiptV2 | null>;
  runAutoSafeOnly: (
    taskActions: unknown[],
    assistantRunId: string | null,
    taskStateId: string | null,
  ) => Promise<LamExecutionReceiptV2 | null>;
  /** Unflagged: runs only what Phil's tool contract already promised the user. */
  runNavigateOnly: (
    taskActions: unknown[],
    assistantRunId: string | null,
    taskStateId: string | null,
  ) => Promise<LamExecutionReceiptV2 | null>;
  executionEnabled: boolean;
  autoSafeEnabled: boolean;
} {
  const ws = useWorkspace() as {
    allowedTabs?: string[] | null;
    nonprofitId?: string;
  };
  // Thread 3, dark: with `phil.action_receipts` off the runner gets no
  // `approveWrite`, so every write stays blocked exactly as before.
  const actionReceiptsOn = useOrgFeatureFlag(
    'phil.action_receipts',
    identity.nonprofitId || ws.nonprofitId || null,
  );
  // One approval per staged action from this window: a second click reuses the
  // first answer (in flight or committed) instead of asking the server again.
  // The server enforces one approval per id regardless.
  const approvals = useRef(new Map<string, Promise<PhilApproveWriteOutcome>>());
  const approveWriteFor = useCallback(
    (nonprofitId: string) =>
      (request: ApproveWriteRequest): Promise<PhilApproveWriteOutcome> => {
        const key = `${nonprofitId}:${request.stagedActionId}`;
        const seen = approvals.current.get(key);
        if (seen) return seen;
        const pending = intelligenceApi
          .philApproveStagedWrite({ ...request, nonprofitId })
          .then((outcome) => {
            if (!outcome.ok) approvals.current.delete(key);
            return outcome;
          });
        approvals.current.set(key, pending);
        return pending;
      },
    [],
  );

  const buildDeps = useCallback(
    (assistantRunId: string | null, taskStateId: string | null): TaskActionRunnerDeps | null => {
      const nonprofitId = identity.nonprofitId || ws.nonprofitId || '';
      if (!nonprofitId) return null;

      const allowedTabs = ws.allowedTabs;
      // `allowedTabs` holds ROOT tab ids (volunteer scoping, staff allowlists),
      // while a navigate target may now be a `<tab>:<section>` address. Compare
      // roots, or every sub-tab navigation would be blocked for exactly the
      // restricted users whose allowlist already grants them the parent tab.
      const canNavigate =
        allowedTabs != null && allowedTabs.length > 0
          ? (modeKey: string) => allowedTabs.includes(navigateTargetRoot(modeKey))
          : undefined;

      return {
        nonprofitId,
        auditContext: {
          userId: identity.userId ?? undefined,
          userEmail: identity.userEmail ?? undefined,
          userName: identity.userName ?? undefined,
          assistantKey: 'phil',
          conversationId: identity.conversationId,
          taskId: taskStateId,
          assistantRunId,
        },
        navigate: (modeKey: string, label?: string) =>
          dispatchDashboardTabNavigation(modeKey, label ?? 'Open workspace'),
        canNavigate,
        fetchConversationSummary: async (opts) =>
          Promise.resolve(buildConversationSummary(identity.messages, opts.maxChars)),
        fetchNavigationContext: async () => ({
          allowedTabs: allowedTabs ?? null,
          nonprofitId,
        }),
        ...(actionReceiptsOn ? { approveWrite: approveWriteFor(nonprofitId) } : {}),
      };
    },
    [
      actionReceiptsOn,
      approveWriteFor,
      identity.conversationId,
      identity.messages,
      identity.nonprofitId,
      identity.userEmail,
      identity.userId,
      identity.userName,
      ws.allowedTabs,
      ws.nonprofitId,
    ],
  );

  const runApplyPlan = useCallback(
    async (
      taskActions: unknown[],
      assistantRunId: string | null,
      taskStateId: string | null,
    ): Promise<LamExecutionReceiptV2 | null> => {
      if (!isPhilLamExecuteEnabled()) return null;
      const deps = buildDeps(assistantRunId, taskStateId);
      if (!deps) return null;
      return runTaskActionsLive(taskActions, {
        mode: 'apply_plan',
        explicitUserConfirmed: true,
        deps,
      });
    },
    [buildDeps],
  );

  const runAutoSafeOnly = useCallback(
    async (
      taskActions: unknown[],
      assistantRunId: string | null,
      taskStateId: string | null,
    ): Promise<LamExecutionReceiptV2 | null> => {
      if (!isPhilLamExecuteAutoSafeEnabled()) return null;
      const deps = buildDeps(assistantRunId, taskStateId);
      if (!deps) return null;
      return runTaskActionsLive(taskActions, {
        mode: 'auto_safe_only',
        deps,
      });
    },
    [buildDeps],
  );

  /**
   * Deliberately reads NO flag. Navigation is announced by Phil as already
   * happening, so the runtime honors it; `runTaskActionsLive` still enforces
   * the closed catalog, the risk policy and the workspace allowlist.
   */
  const runNavigateOnly = useCallback(
    async (
      taskActions: unknown[],
      assistantRunId: string | null,
      taskStateId: string | null,
    ): Promise<LamExecutionReceiptV2 | null> => {
      const deps = buildDeps(assistantRunId, taskStateId);
      if (!deps) return null;
      return runTaskActionsLive(taskActions, {
        mode: 'navigate_only',
        deps,
      });
    },
    [buildDeps],
  );

  return {
    buildDeps,
    runApplyPlan,
    runAutoSafeOnly,
    runNavigateOnly,
    executionEnabled: isPhilLamExecuteEnabled(),
    autoSafeEnabled: isPhilLamExecuteAutoSafeEnabled(),
  };
}
