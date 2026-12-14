import { useEffect, useMemo, useState } from 'react';
import {
  looksLikeRawLeak,
  stakeholderWorkspacesApi,
  type StakeholderCardDefinition,
  type TeamVolunteerShiftHold,
  type WorkspaceStakeholderKind,
} from '@api';
import { useToast } from '@components/ui/Toast';
import type { StakeholderRecordRow } from '../stakeholderRecordRows';
import type { StakeholderCardResolvedData } from '../useStakeholderRoomData';
import { resolveActionsForCard } from './cardActionRegistry';
import type {
  CardActionExecutionContext,
  CardActionExecutionResult,
  CardActionSpec,
  CardActionUndoResult,
} from './cardActionTypes';

function buildDefaultFormValues(action: CardActionSpec | null): Record<string, string> {
  if (!action?.fields) return {};
  const defaults: Record<string, string> = {};
  for (const field of action.fields) {
    defaults[field.key] = field.defaultValue;
  }
  return defaults;
}

function isPreviewScope(workspaceScopeId: string | null): boolean {
  return !workspaceScopeId || workspaceScopeId.includes(':preview:');
}

function toSafeRunnerError(err: unknown, fallback: string): string {
  if (err instanceof TypeError) return fallback;
  const raw = err instanceof Error ? err.message.trim() : '';
  return raw && !looksLikeRawLeak(raw) && !/cannot read properties of/i.test(raw) ? raw : fallback;
}

interface LastExecutionSnapshot {
  readonly action: CardActionSpec;
  readonly ctx: CardActionExecutionContext;
  readonly result: CardActionExecutionResult;
}

export interface UseCardActionRunnerParams {
  readonly principalKind: WorkspaceStakeholderKind;
  readonly principalId: string | null;
  readonly workspaceScopeId: string | null;
  readonly targetNonprofitId: string | null;
  readonly card: StakeholderCardDefinition | null;
  readonly data: StakeholderCardResolvedData | null;
  readonly orgName: string;
  readonly latestRecordUpdatedAtIso?: string;
  readonly onHoldApproved?: (updated: TeamVolunteerShiftHold) => void;
}

export function useCardActionRunner({
  principalKind,
  principalId,
  workspaceScopeId,
  targetNonprofitId,
  card,
  data,
  orgName,
  latestRecordUpdatedAtIso,
  onHoldApproved,
}: UseCardActionRunnerParams) {
  const toast = useToast();
  const [formAction, setFormAction] = useState<CardActionSpec | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [reviewAction, setReviewAction] = useState<CardActionSpec | null>(null);
  const [undoSummary, setUndoSummary] = useState<string | null>(null);
  const [appendedRows, setAppendedRows] = useState<StakeholderRecordRow[]>([]);
  const [lastExecution, setLastExecution] = useState<LastExecutionSnapshot | null>(null);

  useEffect(() => {
    setFormAction(null);
    setReviewAction(null);
    setAppendedRows([]);
    setUndoSummary(null);
    setLastExecution(null);
  }, [card?.key, principalKind]);

  const domainActions = useMemo(
    () => (card ? resolveActionsForCard(principalKind, card) : []),
    [card, principalKind],
  );

  const buildContext = (
    overrideValues?: Readonly<Record<string, string>>,
  ): CardActionExecutionContext | null => {
    if (!card) return null;
    return {
      principalKind,
      principalId,
      workspaceScopeId,
      targetNonprofitId,
      orgName,
      card,
      data,
      formValues: overrideValues ?? formValues,
      latestRecordUpdatedAtIso,
    };
  };

  const runActionDirect = async (
    action: CardActionSpec,
    values: Readonly<Record<string, string>>,
  ) => {
    const ctx = buildContext(values);
    if (!ctx) return;
    let result: CardActionExecutionResult;
    try {
      result = await action.execute(ctx);
    } catch (err) {
      toast.error(toSafeRunnerError(err, 'Action could not be completed.'));
      return;
    }
    if (!result.ok) {
      toast.error(result.errorMessage ?? 'Action could not be completed.');
      return;
    }
    setFormAction(null);
    setReviewAction(null);
    if (result.updatedShiftHold) onHoldApproved?.(result.updatedShiftHold);
    if (result.appendedRow) {
      const nextRow = result.appendedRow;
      setAppendedRows((prev) => [nextRow, ...prev]);
    }
    setLastExecution({ action, ctx, result });
    setUndoSummary(result.summary);
    toast.success(result.summary);
  };

  const triggerAction = (action: CardActionSpec) => {
    const defaults = buildDefaultFormValues(action);
    setFormValues(defaults);
    if (action.fields && action.fields.length > 0) {
      setFormAction(action);
      return;
    }
    if (action.requiresReviewModal !== false) {
      setReviewAction(action);
      return;
    }
    void runActionDirect(action, defaults);
  };

  const submitForm = (event: React.FormEvent) => {
    event.preventDefault();
    if (!formAction) return;
    if (formAction.requiresReviewModal !== false) {
      setReviewAction(formAction);
      setFormAction(null);
      return;
    }
    void runActionDirect(formAction, formValues);
  };

  const reviewEnvelope = useMemo(() => {
    if (!reviewAction || !card) return null;
    return reviewAction.buildEnvelope({
      principalKind,
      principalId,
      workspaceScopeId,
      targetNonprofitId,
      orgName,
      card,
      data,
      formValues,
      latestRecordUpdatedAtIso,
    });
  }, [
    card,
    data,
    formValues,
    latestRecordUpdatedAtIso,
    orgName,
    principalId,
    principalKind,
    reviewAction,
    targetNonprofitId,
    workspaceScopeId,
  ]);

  const finalizeRollbackToStaged = (snap: LastExecutionSnapshot) => {
    setAppendedRows((prev) =>
      snap.result.appendedRow
        ? prev.filter((row) => row.id !== snap.result.appendedRow?.id)
        : prev.slice(1),
    );
    setUndoSummary(null);
    setLastExecution(null);
    setFormValues({ ...snap.ctx.formValues });
    if (snap.action.requiresReviewModal !== false) {
      setReviewAction(snap.action);
    }
  };

  const undoLatest = (): Promise<CardActionUndoResult> => {
    if (!lastExecution) {
      setAppendedRows(([, ...rest]) => rest);
      setUndoSummary(null);
      toast.info('Undo requested; action reverted to staged review.');
      return Promise.resolve({ ok: true });
    }
    const { action, ctx, result } = lastExecution;
    const hasServerReversal = Boolean(
      result.undo || action.undo || (result.createdStoreRowId && ctx.workspaceScopeId),
    );

    if ((isPreviewScope(ctx.workspaceScopeId) || !ctx.principalId) && !hasServerReversal) {
      finalizeRollbackToStaged(lastExecution);
      toast.info('Undo requested; action reverted to staged review.');
      return Promise.resolve({ ok: true });
    }

    if (!hasServerReversal) {
      const errorMessage =
        'Committed server record cannot be automatically undone; issue a formal amendment or revocation.';
      toast.error(errorMessage);
      return Promise.resolve({ ok: false, errorMessage });
    }

    return (async (): Promise<CardActionUndoResult> => {
      try {
        if (result.undo) {
          const rev = await result.undo();
          if (!rev.ok) {
            const msg = rev.errorMessage ?? 'Could not reverse committed record on server.';
            toast.error(msg);
            return { ok: false, errorMessage: msg };
          }
        } else if (action.undo) {
          const rev = await action.undo(ctx);
          if (!rev.ok) {
            const msg = rev.errorMessage ?? 'Could not reverse committed record on server.';
            toast.error(msg);
            return { ok: false, errorMessage: msg };
          }
        }
        if (result.createdStoreRowId && ctx.workspaceScopeId) {
          await stakeholderWorkspacesApi.archiveStoreRow(
            result.createdStoreRowId,
            ctx.workspaceScopeId,
          );
        }
        finalizeRollbackToStaged(lastExecution);
        toast.success('Reversed committed record and restored staged review.');
        return { ok: true };
      } catch (err) {
        const msg = toSafeRunnerError(err, 'Could not reverse committed record on server.');
        toast.error(msg);
        return { ok: false, errorMessage: msg };
      }
    })();
  };

  return {
    domainActions,
    formAction,
    setFormAction,
    formValues,
    setFormValues,
    reviewAction,
    setReviewAction,
    reviewEnvelope,
    undoSummary,
    setUndoSummary,
    appendedRows,
    triggerAction,
    submitForm,
    confirmReview: () => {
      if (reviewAction) void runActionDirect(reviewAction, formValues);
    },
    undoLatest,
  };
}
