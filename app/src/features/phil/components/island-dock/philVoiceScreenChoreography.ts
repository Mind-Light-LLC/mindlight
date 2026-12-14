import type { ExtractedVoiceTurnResult } from '../../hooks/philVoiceTurnResult';
import type { LamExecutionReceiptV2 } from '../../lam/executor/taskActionRunnerDeps';
import type { PhilUiAction } from '../../runtime/philEnvelope';
import type { PhilMessage } from '../../types';

export interface VoiceTurnChoreographyInput {
  turnId: string;
  payload: Record<string, unknown>;
  extracted: ExtractedVoiceTurnResult;
  nonprofitId: string;
  conversationId: string | null;
  allowedTabs?: string[] | null;
}

export interface VoiceTurnChoreographyResult {
  lamExecution?: LamExecutionReceiptV2;
  uiActions?: PhilMessage['uiActions'];
  needsSheetReview: boolean;
  didNavigate: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractEnvelopeUiActions(
  payload: Record<string, unknown>,
): PhilMessage['uiActions'] | undefined {
  const artifacts = isPlainRecord(payload.artifacts) ? payload.artifacts : null;
  const raw = Array.isArray(payload.uiActions)
    ? payload.uiActions
    : Array.isArray(artifacts?.uiActions)
      ? artifacts.uiActions
      : undefined;
  if (!Array.isArray(raw)) return undefined;
  const valid = raw.filter(isPlainRecord) as unknown as PhilUiAction[];
  return valid.length > 0 ? valid : undefined;
}

/**
 * True when a live voice turn produced an interactive confirmation, clarify
 * question, or structured card that requires the Phil sheet on screen for
 * human review.
 */
export function voiceTurnNeedsSheetReview(extracted: ExtractedVoiceTurnResult): boolean {
  if (extracted.draftAction !== null) return true;
  if (Array.isArray(extracted.clarifyQuestions) && extracted.clarifyQuestions.length > 0) {
    return true;
  }
  if (Array.isArray(extracted.cards) && extracted.cards.length > 0) {
    return true;
  }
  if (
    Array.isArray(extracted.blocks) &&
    extracted.blocks.some(
      (block) => isPlainRecord(block) && (block as { kind?: unknown }).kind === 'card',
    )
  ) {
    return true;
  }
  if (
    Array.isArray(extracted.taskActions) &&
    extracted.taskActions.some(
      (step) => isPlainRecord(step) && (step as { risk?: unknown }).risk === 'commits_on_approve',
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Executes auto-safe LAM `taskActions` (`navigate`, `open_record`, `open_modal`,
 * `fetch_context`) plus pure safe UI launchers (`open_creation_flow`,
 * `open_team_invite`, `open_integration_connect`) regardless of whether the
 * Phil sheet is currently open or closed, returning the receipt and sheet
 * choreography signals.
 */
export async function executeVoiceTurnChoreography({
  turnId,
  payload,
  extracted,
  nonprofitId,
  conversationId,
  allowedTabs,
}: VoiceTurnChoreographyInput): Promise<VoiceTurnChoreographyResult> {
  const needsSheetReview = voiceTurnNeedsSheetReview(extracted);
  const uiActions = extractEnvelopeUiActions(payload);

  const hasTaskActions = Array.isArray(extracted.taskActions) && extracted.taskActions.length > 0;
  let receipt: LamExecutionReceiptV2 | undefined;
  let didLaunchUi = false;

  const [
    { navigateTargetRoot },
    { dispatchLamOpenModal, dispatchSafePhilUiLauncher, extractSafePhilUiLaunchers },
  ] = await Promise.all([
    // eslint-disable-next-line no-restricted-syntax -- lazy-load navigation target root parser on voice turn completion
    import('../../lam/catalog/targets/navigation'),
    // eslint-disable-next-line no-restricted-syntax -- lazy-load modal and safe UI launcher helpers on voice turn completion
    import('../../lam/executor/dispatchLamOpenModal'),
  ]);

  const canNavigate = Array.isArray(allowedTabs)
    ? (modeKey: string) => allowedTabs.includes(navigateTargetRoot(modeKey))
    : undefined;

  if (hasTaskActions && nonprofitId) {
    const [{ runTaskActionsLive }, { dispatchDashboardTabNavigation }] = await Promise.all([
      // eslint-disable-next-line no-restricted-syntax -- lazy-load LAM runner only when a voice turn emits taskActions
      import('../../lam/executor/runTaskActionsLive'),
      // eslint-disable-next-line no-restricted-syntax -- lazy-load tab navigation dispatcher only on voice taskActions
      import('../../runtime/philUiActionBus'),
    ]);

    receipt = await runTaskActionsLive(extracted.taskActions!, {
      mode: 'auto_safe_only',
      deps: {
        nonprofitId,
        auditContext: {
          assistantKey: 'phil',
          conversationId,
          assistantRunId: turnId,
        },
        navigate: (modeKey: string, label?: string) =>
          dispatchDashboardTabNavigation(modeKey, label ?? 'Open workspace'),
        canNavigate,
        openModal: (target: string, args: Record<string, unknown>, intent?: string) =>
          dispatchLamOpenModal(target, args, intent, { canNavigate }),
      },
    });
  }

  const safeLaunchers = extractSafePhilUiLaunchers(payload, extracted.cards ?? null);
  for (const launcher of safeLaunchers) {
    const launched = await dispatchSafePhilUiLauncher(launcher, { canNavigate });
    if (launched) {
      didLaunchUi = true;
    }
  }

  const didNavigate =
    Boolean(
      receipt?.steps.some(
        (step) =>
          (step.actionKind === 'navigate' || step.actionKind === 'open_modal') &&
          step.status === 'ok',
      ),
    ) || didLaunchUi;

  return {
    ...(receipt !== undefined ? { lamExecution: receipt } : {}),
    ...(uiActions !== undefined ? { uiActions } : {}),
    needsSheetReview,
    didNavigate,
  };
}
