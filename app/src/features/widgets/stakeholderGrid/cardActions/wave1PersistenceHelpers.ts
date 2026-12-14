import {
  clearinghouseApi,
  foundationGmsApi,
  grantsApi,
  looksLikeRawLeak,
  stakeholderWorkspacesApi,
  type ClarificationTopicKind,
  type FoundationReviewRecommendation,
  type WorkspaceScopeKind,
  type WorkspaceSourceMode,
} from '@api';
import type {
  CardActionExecutionContext,
  CardActionExecutionResult,
  CardActionUndoResult,
} from './cardActionTypes';

export function isWave1PreviewScope(ctx: CardActionExecutionContext): boolean {
  return !ctx.workspaceScopeId || ctx.workspaceScopeId.includes(':preview:') || !ctx.principalId;
}

export function requireWave1TargetNonprofit(
  ctx: CardActionExecutionContext,
  missingMessage: string,
): string {
  const target = ctx.targetNonprofitId?.trim() || '';
  if (!target) throw new Error(missingMessage);
  return target;
}

export function unwrapWave1Api<T>(
  res: { data: T | null; error: unknown },
  fallback = 'Unable to complete record operation.',
): T | null {
  if (res.error) {
    if (res.error instanceof Error) throw res.error;
    const msg =
      typeof (res.error as { message?: unknown })?.message === 'string'
        ? String((res.error as { message: string }).message)
        : fallback;
    throw new Error(msg);
  }
  return res.data;
}

export function toSafeWave1Error(err: unknown, disciplineLabel: string): string {
  if (err instanceof TypeError) {
    return `Unable to complete this ${disciplineLabel} action right now. Verify connection and try again.`;
  }
  const raw = err instanceof Error ? err.message.trim() : '';
  if (!raw || looksLikeRawLeak(raw) || /cannot read properties of/i.test(raw)) {
    return `Unable to complete this ${disciplineLabel} action right now. Verify permissions and try again.`;
  }
  return raw;
}

export function buildBilateralSnapshotUndo(
  snapshotId: string | undefined | null,
  disciplineLabel: string,
): (() => Promise<CardActionUndoResult>) | undefined {
  const cleanId = snapshotId?.trim() || '';
  if (!cleanId) return undefined;
  return async () => {
    const rev = await clearinghouseApi.revokeBilateralSnapshot(cleanId);
    if (rev.error) {
      return { ok: false, errorMessage: toSafeWave1Error(rev.error, disciplineLabel) };
    }
    return { ok: true };
  };
}

export async function createCustomWorkspaceWithUndo(params: {
  workspaceScopeId: string;
  scopeKind: WorkspaceScopeKind;
  label: string;
  sourceMode: WorkspaceSourceMode;
  provenanceSummary?: string;
}): Promise<(() => Promise<CardActionUndoResult>) | undefined> {
  const created = await stakeholderWorkspacesApi.createCustomWorkspace(params);
  if (!created?.id) return undefined;
  return async () => {
    await stakeholderWorkspacesApi.archiveCustomWorkspace(created.id, params.workspaceScopeId);
    return { ok: true };
  };
}

export async function recordLiveFoundationReview(params: {
  ctx: CardActionExecutionContext;
  foundationPrincipalId: string;
  recommendation: FoundationReviewRecommendation;
  overallScore: number;
}) {
  const subs =
    unwrapWave1Api(
      await foundationGmsApi.listFoundationRfpSubmissions(params.foundationPrincipalId),
    ) ?? [];
  const explicitSubId = params.ctx.formValues.submissionId?.trim() || '';
  const targetNp = params.ctx.targetNonprofitId?.trim() || '';
  const sub =
    subs.find((entry) =>
      explicitSubId ? entry.id === explicitSubId : !targetNp || entry.nonprofit_id === targetNp,
    ) ?? subs[0];
  const submissionId = explicitSubId || sub?.id?.trim() || '';
  const nonprofitId = targetNp || sub?.nonprofit_id?.trim() || '';
  if (!submissionId || !nonprofitId) {
    throw new Error('Select a live RFP submission and target nonprofit before recording a review.');
  }
  return foundationGmsApi.upsertFoundationApplicationReview({
    submissionId,
    foundationPrincipalId: params.foundationPrincipalId,
    nonprofitId,
    recommendation: params.recommendation,
    overallScore: params.overallScore,
  });
}

export async function releaseLiveFoundationTranche(params: {
  ctx: CardActionExecutionContext;
  foundationPrincipalId: string;
  paymentReference: string;
  disbursedAt: string;
}) {
  const list =
    unwrapWave1Api(
      await foundationGmsApi.listFoundationGrantTranches(params.foundationPrincipalId),
    ) ?? [];
  const explicitId = params.ctx.formValues.trancheId?.trim() || '';
  const targetNp = params.ctx.targetNonprofitId?.trim() || '';
  const pending =
    list.find(
      (t) =>
        t.status !== 'disbursed' &&
        (explicitId ? t.id === explicitId : !targetNp || t.nonprofit_id === targetNp),
    ) ?? list.find((t) => t.status !== 'disbursed');
  const trancheId = explicitId || pending?.id?.trim() || '';
  if (!trancheId) {
    throw new Error('No pending grant tranche is eligible for release.');
  }
  return foundationGmsApi.releaseFoundationGrantTranche({
    trancheId,
    status: 'disbursed',
    paymentReference: params.paymentReference,
    disbursedAt: params.disbursedAt,
  });
}

export async function syncLiveFoundationClarification(params: {
  ctx: CardActionExecutionContext;
  foundationPrincipalId: string;
  subject: string;
  topicKind: ClarificationTopicKind;
  body: string;
}) {
  const nonprofitId = requireWave1TargetNonprofit(
    params.ctx,
    'Select a target nonprofit before running this bilateral Foundation action.',
  );
  const threads =
    unwrapWave1Api(
      await foundationGmsApi.listBilateralClarificationThreads(params.foundationPrincipalId),
    ) ?? [];
  const open = threads.find((t) => t.subject === params.subject && t.status !== 'closed');
  return open
    ? foundationGmsApi.appendBilateralClarificationMessage({
        threadId: open.id,
        body: params.body,
        senderSide: 'foundation',
      })
    : foundationGmsApi.createBilateralClarificationThread({
        counterpartyPrincipalId: params.foundationPrincipalId,
        nonprofitId,
        subject: params.subject,
        topicKind: params.topicKind,
        initialMessageBody: params.body,
      });
}

export async function submitLiveNonprofitGrantSnapshot(params: {
  ctx: CardActionExecutionContext;
  nonprofitId: string;
  title: string;
  note: string;
  cents: number;
}): Promise<Partial<CardActionExecutionResult>> {
  let grantApplicationId = params.ctx.formValues.applicationId?.trim() || '';
  if (!grantApplicationId) {
    const apps = unwrapWave1Api(await grantsApi.listApplications(params.nonprofitId));
    const rows = Array.isArray(apps) ? (apps as ReadonlyArray<{ id?: unknown }>) : [];
    const foundId = rows.find((r) => typeof r.id === 'string' && r.id.trim())?.id;
    grantApplicationId = typeof foundId === 'string' ? foundId.trim() : '';
  }
  if (!grantApplicationId) {
    throw new Error(
      'Select or create an active grant application before submitting a unified snapshot.',
    );
  }
  const submitted = unwrapWave1Api(
    await clearinghouseApi.submitUnifiedGrantSnapshot({
      nonprofitId: params.nonprofitId,
      grantApplicationId,
      title: params.title,
      artifactKind: 'full_grant_proposal',
      canonicalDocumentAst: { note: params.note, zeroPiiVerified: true },
      structuredSchedules: { drawdownCents: params.cents },
      requestedAmountCents: params.cents,
      markApplicationSubmitted: true,
    }),
  );
  const undo = buildBilateralSnapshotUndo(submitted?.snapshot?.id, 'nonprofit');
  return undo ? { undo } : {};
}
