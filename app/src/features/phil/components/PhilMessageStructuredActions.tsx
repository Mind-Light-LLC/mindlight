import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { PhilDomainIntakeCard } from './PhilDomainIntakeCard';
import type { PhilMessage } from '../types';
import { PhilWorkBuilderCta } from '../workBuilder/components/PhilWorkBuilderCta';
import { PhilStagedCommitCard } from './PhilStagedCommitCard';
import { readStagedEditCurrentValue } from '../runtime/stagedEditCurrentValue';
import { PhilRecipeTraceLine } from './PhilRecipeTraceLine';
import {
  parseStagedBoardPackage,
  parseStagedCommitAction,
  parseStagedConnectorStack,
  parseStagedVaultLogin,
} from '../runtime/stagedCommitAction';
import { parseStagedProgramChecklist } from '../runtime/stagedProgramChecklist';
import { usePhilStagedCommitApproval } from '../hooks/usePhilStagedCommitApproval';
import { PhilActionReceipts } from './PhilActionReceipt';

const PhilProgramIntakeCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so intake card stays out of the eager header chunk
  import('./PhilProgramIntakeCard').then((module) => ({
    default: module.PhilProgramIntakeCard,
  })),
);

const PhilProgramStagingChecklist = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so multi-program checklist stays out of the eager header chunk
  import('./PhilProgramStagingChecklist').then((module) => ({
    default: module.PhilProgramStagingChecklist,
  })),
);
const PhilSurfaceEditCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so surface card stays out of the eager header chunk
  import('./PhilSurfaceEditCard').then((module) => ({
    default: module.PhilSurfaceEditCard,
  })),
);
const PhilBoardPackageCard = React.lazy(() =>
  // The card reads the finance hooks. A static import pulled a 372 KB shared chunk into chat.
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so finance stays out of the chat bundle
  import('./PhilBoardPackageCard').then((module) => ({
    default: module.PhilBoardPackageCard,
  })),
);
const PhilVaultLoginCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so vault modal stays out of the eager header chunk
  import('./PhilVaultLoginCard').then((m) => ({ default: m.PhilVaultLoginCard })),
);
const PhilConnectorStackCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so connector stack stays out of the eager header chunk
  import('./PhilConnectorStackCard').then((m) => ({ default: m.PhilConnectorStackCard })),
);

type PhilMessageStructuredActionsProps = {
  msg: PhilMessage;
  nonprofitId: string | null | undefined;
  conversationId: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  allowSubmit: boolean;
  lamExecutionEnabled?: boolean;
  lamApplyingRunId?: string | null;
  onApplyLamPlan?: (msg: PhilMessage) => void | Promise<void>;
};

export function PhilMessageStructuredActions({
  msg,
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  allowSubmit,
  lamExecutionEnabled = false,
  lamApplyingRunId = null,
  onApplyLamPlan,
}: PhilMessageStructuredActionsProps) {
  const taskActions = Array.isArray(msg.taskActions) ? msg.taskActions : [];
  const hasLamSteps = msg.role === 'assistant' && taskActions.length > 0;

  // Staged `commits_on_approve` action (grant/mission) from the v3 envelope. Rendered as
  // an explicit approve -> execute affordance; the server enforces the gate + approval.
  const stagedCommit = React.useMemo(
    () => (msg.role === 'assistant' ? parseStagedCommitAction(msg.draftAction) : null),
    [msg.role, msg.draftAction],
  );
  // The staged board package runs on the client through the Studio preparer,
  // so it has its own parser and card and never reaches a commit endpoint.
  const stagedBoardPackage = React.useMemo(
    () => (msg.role === 'assistant' ? parseStagedBoardPackage(msg.draftAction) : null),
    [msg.role, msg.draftAction],
  );
  const stagedConnectorStack = React.useMemo(
    () => (msg.role === 'assistant' ? parseStagedConnectorStack(msg.draftAction) : null),
    [msg.role, msg.draftAction],
  );
  const stagedVaultLogin = React.useMemo(
    () =>
      msg.role === 'assistant' && !stagedConnectorStack
        ? parseStagedVaultLogin(msg.draftAction, msg.content)
        : null,
    [msg.role, msg.draftAction, msg.content, stagedConnectorStack],
  );
  const approveStagedCommit = usePhilStagedCommitApproval(nonprofitId, {
    userId,
    userEmail,
    userName,
    conversationId,
  });
  // Split by kind up front: the discriminant survives narrowing this way, and
  // program_intake / surface_edit render through their own cards (the staged
  // card is at cap).
  const stagedIntake = stagedCommit?.kind === 'program_intake' ? stagedCommit : null;
  const programChecklist = React.useMemo(
    () =>
      msg.role === 'assistant' ? parseStagedProgramChecklist(msg.draftAction, msg.taskActions) : [],
    [msg.role, msg.draftAction, msg.taskActions],
  );
  const singleIntakeAction = React.useMemo(() => {
    if (programChecklist.length !== 1) return null;
    if (stagedIntake) return stagedIntake;
    const only = programChecklist[0];
    return {
      kind: 'program_intake' as const,
      name: only.name,
      payload: only.payload,
      missing: only.missing,
      prose: only.prose,
    };
  }, [programChecklist, stagedIntake]);
  const showProgramChecklist = programChecklist.length >= 2;
  const suppressLamApplyForProgramCreate =
    programChecklist.length > 0 &&
    taskActions.length > 0 &&
    taskActions.every(
      (step) =>
        typeof step === 'object' &&
        step !== null &&
        (step as Record<string, unknown>).target === 'program-create',
    );
  const stagedSurfaceEdit = stagedCommit?.kind === 'surface_edit' ? stagedCommit : null;
  const stagedOther =
    stagedCommit && stagedCommit.kind !== 'program_intake' && stagedCommit.kind !== 'surface_edit'
      ? stagedCommit
      : null;
  const applying =
    lamApplyingRunId &&
    typeof msg.assistantRunId === 'string' &&
    msg.assistantRunId === lamApplyingRunId;

  const runtime =
    msg.runtime && typeof msg.runtime === 'object' && !Array.isArray(msg.runtime)
      ? (msg.runtime as Record<string, unknown>)
      : null;
  const lamVal = runtime?.lamClientValidation as
    { outcome?: string; errors?: string[] } | undefined;
  const lamOutcome = typeof lamVal?.outcome === 'string' ? lamVal.outcome : '';
  const showLamValidationIssue =
    Boolean(lamVal) &&
    lamOutcome !== 'ok' &&
    (hasLamSteps || lamOutcome === 'invalid' || lamOutcome === 'not_array');

  let lamIssueCopy = '';
  if (showLamValidationIssue) {
    const errs = Array.isArray(lamVal?.errors)
      ? lamVal!.errors!.filter((e) => typeof e === 'string')
      : [];
    lamIssueCopy =
      errs.length > 0
        ? errs.join(' ')
        : 'This plan did not pass client validation. Try a narrower prompt or fewer steps.';
  }

  return (
    <>
      {lamIssueCopy ? (
        <div
          data-testid="phil-lam-validation-notice"
          style={{
            marginTop: '0.45rem',
            padding: '0.45rem 0.55rem',
            borderRadius: 8,
            fontSize: '0.78rem',
            background: 'color-mix(in srgb, var(--ml-color-warning, #fbbf24) 12%, transparent)',
            color: 'var(--ml-color-danger-ink, #92400e)',
            border:
              '1px solid color-mix(in srgb, var(--ml-color-warning, #b45309) 25%, transparent)',
          }}
        >
          {lamIssueCopy}
        </div>
      ) : null}
      {msg.intakeForm && allowSubmit && !msg.workBuilder ? (
        <PhilDomainIntakeCard
          form={msg.intakeForm}
          nonprofitId={nonprofitId}
          conversationId={conversationId}
          userId={userId}
          userEmail={userEmail}
          userName={userName}
          allowNavigate={allowSubmit}
        />
      ) : null}
      {msg.intakeForm && !allowSubmit && !msg.workBuilder ? (
        <div
          style={{
            marginTop: '0.5rem',
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted, #94a3b8)',
            fontStyle: 'italic',
          }}
        >
          Intake actions are disabled in read-only shared threads.
        </div>
      ) : null}
      {msg.workBuilder ? (
        <PhilWorkBuilderCta
          launch={msg.workBuilder}
          nonprofitId={nonprofitId}
          conversationId={conversationId}
          userId={userId}
          userEmail={userEmail}
          userName={userName}
          allowSubmit={allowSubmit}
        />
      ) : null}

      {showProgramChecklist ? (
        <React.Suspense fallback={null}>
          <PhilProgramStagingChecklist
            items={programChecklist}
            allowApprove={allowSubmit}
            onApprove={approveStagedCommit}
          />
        </React.Suspense>
      ) : singleIntakeAction ? (
        <React.Suspense fallback={null}>
          <PhilProgramIntakeCard
            action={singleIntakeAction}
            allowApprove={allowSubmit}
            onApprove={approveStagedCommit}
          />
        </React.Suspense>
      ) : null}
      {stagedSurfaceEdit ? (
        <React.Suspense fallback={null}>
          <PhilSurfaceEditCard
            action={stagedSurfaceEdit}
            allowApprove={allowSubmit}
            onApprove={approveStagedCommit}
          />
        </React.Suspense>
      ) : null}
      {stagedBoardPackage ? (
        <React.Suspense fallback={null}>
          <PhilBoardPackageCard
            action={stagedBoardPackage}
            nonprofitId={nonprofitId}
            allowApprove={allowSubmit}
          />
        </React.Suspense>
      ) : null}
      {stagedConnectorStack ? (
        <React.Suspense fallback={null}>
          <PhilConnectorStackCard
            items={stagedConnectorStack.items}
            nonprofitId={nonprofitId}
            allowApprove={allowSubmit}
            syncSummary={stagedConnectorStack.syncSummary}
          />
        </React.Suspense>
      ) : null}
      {stagedVaultLogin ? (
        <React.Suspense fallback={null}>
          <PhilVaultLoginCard
            action={stagedVaultLogin}
            nonprofitId={nonprofitId}
            allowApprove={allowSubmit}
          />
        </React.Suspense>
      ) : null}
      {stagedOther ? (
        <PhilStagedCommitCard
          action={stagedOther}
          allowApprove={allowSubmit}
          onApprove={approveStagedCommit}
          readCurrentValue={
            stagedOther.kind === 'mission_edit'
              ? () => readStagedEditCurrentValue(nonprofitId, stagedOther)
              : undefined
          }
        />
      ) : null}

      {msg.role === 'assistant' ? <PhilRecipeTraceLine draftAction={msg.draftAction} /> : null}
      <PhilActionReceipts lamExecution={msg.lamExecution} nonprofitId={nonprofitId} />

      {hasLamSteps && lamExecutionEnabled && !suppressLamApplyForProgramCreate ? (
        <div style={{ marginTop: '0.65rem' }}>
          {!msg.lamExecution ? (
            <button
              type="button"
              data-testid="phil-lam-apply-plan"
              disabled={Boolean(applying) || !allowSubmit}
              onClick={() => void onApplyLamPlan?.(msg)}
              style={{
                fontSize: '0.82rem',
                padding: '0.35rem 0.75rem',
                borderRadius: 8,
                border: '1px solid var(--ml-color-border-subtle, #cbd5e1)',
                background: String(neutralGlass().background),
                cursor: applying || !allowSubmit ? 'not-allowed' : 'pointer',
              }}
            >
              {applying ? 'Applying plan…' : 'Apply plan'}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
