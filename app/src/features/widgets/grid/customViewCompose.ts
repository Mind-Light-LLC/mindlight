/**
 * Async compose, hydrate, and save helpers for custom view cards so customViewRuntime
 * remains focused on in-place draft lifecycle state and controller coordination.
 */
import { api } from '@api/client';
import { getNonprofitById } from '@api/domains/nonprofits';
import type { WidgetProposalProvenance } from '@api/domains/taskBank';
import {
  viewCardsApi,
  type CustomViewScope,
  type InstalledViewCard,
} from '@api/domains/widgets/viewCardsApi';
import { listOrgFeatureFlags } from '@api/domains/orgFeatureFlags';
import {
  VIEW_DATASET_CATALOG,
  checkPublicShareClearance,
  checkViewCreationClearance,
  inferPromptViewIntent,
} from '@lib/viewSpec';
import type { TaskDescriptorV1, ViewDescriptorV1 } from '@lib/widgetDescriptorV1';
import type { DevelopingStage } from './V8DevelopingCard';
import {
  checkComposePolicyError,
  evaluateCardAccessPolicy,
  isAuditorViewer,
  type CardAccessPolicy,
} from './cardAccessPolicy';
import type { CardViewer } from './cardVisibility';
import {
  sanitizeProposalProvenance,
  viewDescriptorToRenderDescriptor,
  viewDescriptorToSaveDescriptor,
  type RawProposalProvenance,
} from './customViewAdapter';
import type { ViewDatasetKind, ViewRenderDescriptor } from './viewNormalize';
import {
  isTaskDescriptorV1,
  taskDatasetForDescriptor,
  type TaskDraftVerificationResult,
} from './viewEvaluator';
import {
  allowedMarksForDataset,
  isMarkCompatibleWithDataset,
  validateViewDescriptorValue,
} from './widgetValueContract';

interface ComposeViewResponse {
  readonly ok?: boolean;
  readonly kind?: 'view' | 'task' | 'tool';
  readonly error?: string;
  readonly title?: string;
  readonly detail?: string;
  readonly explanation?: string;
  readonly descriptor?: ViewDescriptorV1 | TaskDescriptorV1 | Record<string, unknown>;
  readonly provenance?: RawProposalProvenance;
}

export interface DraftRecord {
  readonly key: string;
  readonly prompt: string;
  readonly status: 'developing' | 'ready';
  readonly stage: DevelopingStage;
  readonly kind?: 'view' | 'task';
  readonly dataset: ViewDatasetKind;
  readonly span: 'standard' | 'wide';
  readonly explanation?: string | null;
  readonly verificationDetail?: string | null;
  readonly errorMessage?: string | null;
  readonly saveError?: string | null;
  readonly descriptor?: ViewRenderDescriptor;
  readonly taskDescriptor?: TaskDescriptorV1;
  readonly testOutput?: TaskDraftVerificationResult | null;
  readonly viewerScope: CustomViewScope;
  readonly provenance: WidgetProposalProvenance | null;
  readonly saving?: boolean;
}

const COMPOSE_ERRORS: Readonly<Record<string, string>> = {
  widgets_off: 'Custom cards are not enabled for this organization yet.',
  quota_exhausted: 'Your monthly Phil credit allowance is used up.',
  forbidden: 'Only an active member of this organization can draft a card.',
  unauthorized: 'Sign in again to draft a card with Phil.',
  invalid_request: 'Describe what the card should show in a few words.',
  invalid_proposal: 'Phil could not draft that card. Try rephrasing your request.',
  provider_unavailable: 'Phil is temporarily busy. Please try again in a moment.',
  usage_unavailable: 'Could not record Phil usage for this workspace. Please try again.',
  unavailable: 'Phil could not reach the card builder right now. Please try again.',
};

const GENERIC_NON_2XX_MSG = 'Edge Function returned a non-2xx status code';

async function unwrapComposeInvokePayload(
  data: ComposeViewResponse | null,
  error: unknown,
): Promise<ComposeViewResponse | null> {
  if (data) return data;
  const ctx =
    error && typeof error === 'object' && 'context' in error
      ? (error as { context?: unknown }).context
      : null;
  if (!ctx || typeof ctx !== 'object' || typeof (ctx as Response).json !== 'function') return null;
  try {
    const r = ctx as Response;
    const p: unknown = await (typeof r.clone === 'function' ? r.clone() : r).json();
    return p && typeof p === 'object' && !Array.isArray(p) ? (p as ComposeViewResponse) : null;
  } catch {
    return null;
  }
}

const VERIFIED_STATUSES = new Set(['document_verified', 'fully_verified']);

type DetailRef = { readonly title?: string; readonly detail?: string } | null | undefined;
const detailMsg = (x: DetailRef, fb: string): string =>
  x?.title && x?.detail ? `${x.title}. ${x.detail}` : (x?.detail ?? fb);

const formatComposeError = (p: ComposeViewResponse | null | undefined, err?: string): string => {
  const cleaned = err?.trim() === GENERIC_NON_2XX_MSG ? '' : (err?.trim() ?? '');
  const mapped = COMPOSE_ERRORS[typeof p?.error === 'string' ? p.error : ''];
  return detailMsg(p, mapped ?? (cleaned || COMPOSE_ERRORS.unavailable));
};

async function readOrgVerified(nonprofitId: string): Promise<boolean> {
  try {
    const org = (await getNonprofitById(nonprofitId)) as { verification_status?: unknown } | null;
    return (
      typeof org?.verification_status === 'string' && VERIFIED_STATUSES.has(org.verification_status)
    );
  } catch {
    return false;
  }
}

/** Loads feature flag state, org verification status, and installed custom cards for one page. */
export async function hydrateCustomViewPage(
  nonprofitId: string,
  tab: InstalledViewCard['tab'],
  pageId: string | null,
): Promise<{
  readonly buildEnabled: boolean;
  readonly orgVerified: boolean;
  readonly installedCards: InstalledViewCard[];
}> {
  const [flagsRes, orgVerified, cardsRes] = await Promise.all([
    listOrgFeatureFlags(nonprofitId).catch((err: unknown) => ({
      data: [],
      error: err instanceof Error ? err : new Error('Feature flags failed to load'),
    })),
    readOrgVerified(nonprofitId),
    viewCardsApi
      .listInstalledForPage(nonprofitId, tab, pageId)
      .catch(() => ({ data: [] as InstalledViewCard[], error: null })),
  ]);
  const flags = Array.isArray(flagsRes.data) ? flagsRes.data : [];
  const buildDisabled = flags.some(
    (f) => f.flag_key === 'cards.build_with_phil' && f.enabled === false,
  );
  return {
    buildEnabled: Boolean(nonprofitId) && !flagsRes.error && !buildDisabled,
    orgVerified,
    installedCards: cardsRes.data ?? [],
  };
}

const clearanceError = (decision: {
  readonly allowed: boolean;
  readonly title?: string;
  readonly detail?: string;
}): string => detailMsg(decision, 'Action is not permitted for your role.');

/** Checks prompt intent, per-card RBAC policy, and dataset clearance before adding a developing draft card. */
export function precheckDraftPrompt(
  prompt: string,
  tab: InstalledViewCard['tab'],
  viewer: CardViewer,
  options?: { readonly accessPolicy?: CardAccessPolicy },
): {
  readonly dataset?: ViewDatasetKind;
  readonly span?: 'standard' | 'wide';
  readonly errorMessage: string | null;
} {
  const intent = inferPromptViewIntent(prompt, tab);
  const policyErr = checkComposePolicyError({
    prompt,
    viewer,
    dataset: intent.dataset,
    accessPolicy: options?.accessPolicy,
  });
  if (policyErr) return { errorMessage: policyErr };
  const pre = checkViewCreationClearance(
    { dataset: intent.dataset, detailLevel: intent.detailLevel },
    viewer,
  );
  if (!pre.allowed) return { errorMessage: clearanceError(pre) };
  const span: 'standard' | 'wide' =
    intent.descriptor.span === 'wide' || intent.mark === 'gantt' ? 'wide' : 'standard';
  return { dataset: intent.dataset, span, errorMessage: null };
}

export type ComposeProposalResult =
  | {
      readonly ok: true;
      readonly kind: 'view';
      readonly descriptor: ViewRenderDescriptor;
      readonly explanation: string;
      readonly provenance: WidgetProposalProvenance | null;
    }
  | {
      readonly ok: true;
      readonly kind: 'task';
      readonly descriptor: TaskDescriptorV1;
      readonly explanation: string;
      readonly provenance: WidgetProposalProvenance | null;
    }
  | { readonly ok: false; readonly errorMessage: string };

/** Invokes widget-compose (default `kind: 'auto'`), verifies clearance, and normalizes view or task proposals. */
export async function composeWidgetProposal(
  nonprofitId: string,
  tab: InstalledViewCard['tab'],
  prompt: string,
  viewer: CardViewer,
  options?: { readonly kind?: 'auto' | 'view' | 'task'; readonly accessPolicy?: CardAccessPolicy },
): Promise<ComposeProposalResult> {
  if (options?.accessPolicy) {
    const prePolicy = evaluateCardAccessPolicy(options.accessPolicy, viewer);
    if (!prePolicy.allowed) {
      return {
        ok: false,
        errorMessage: prePolicy.message ?? 'Action is not permitted for your role.',
      };
    }
  }
  if (options?.kind === 'task' && isAuditorViewer(viewer)) {
    return {
      ok: false,
      errorMessage:
        "Can't create workflow: auditor seats have read-only access and cannot create workspace automations.",
    };
  }
  const res = await api.supabase.functions
    .invoke<ComposeViewResponse>('widget-compose', {
      body: { nonprofitId, tab, kind: options?.kind ?? 'auto', prompt },
    })
    .catch((err: unknown) => ({
      data: null,
      error: { message: err instanceof Error ? err.message : '' },
    }));
  const payload = await unwrapComposeInvokePayload(res.data, res.error);
  if (res.error || !payload?.ok || !payload.descriptor) {
    const msg =
      res.error && typeof res.error === 'object' && 'message' in res.error
        ? String((res.error as { message?: unknown }).message ?? '')
        : '';
    return { ok: false, errorMessage: formatComposeError(payload, msg) };
  }
  const raw = payload.descriptor as unknown as Record<string, unknown>;
  const resolvedKind =
    payload.kind === 'task' || payload.kind === 'view'
      ? payload.kind
      : raw.kind === 'task' || ('actions' in raw && 'trigger' in raw)
        ? 'task'
        : 'view';
  const summary = typeof raw.summary === 'string' ? raw.summary.trim() : '';
  const explanation =
    typeof payload.explanation === 'string' && payload.explanation.trim()
      ? payload.explanation.trim()
      : summary ||
        `Drafted ${typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Custom card'} from your workspace records.`;
  const provenance = sanitizeProposalProvenance(payload.provenance);
  if (resolvedKind === 'task') {
    if (!isTaskDescriptorV1(payload.descriptor))
      return { ok: false, errorMessage: COMPOSE_ERRORS.invalid_proposal };
    const ds = taskDatasetForDescriptor(payload.descriptor, payload.descriptor.tab);
    const policyErr = checkComposePolicyError({
      prompt,
      viewer,
      dataset: ds,
      accessPolicy: options?.accessPolicy,
      isTask: true,
    });
    if (policyErr) return { ok: false, errorMessage: policyErr };
    const post = checkViewCreationClearance({ dataset: ds, detailLevel: 'summary' }, viewer);
    return post.allowed
      ? { ok: true, kind: 'task', descriptor: payload.descriptor, explanation, provenance }
      : { ok: false, errorMessage: clearanceError(post) };
  }
  const v = payload.descriptor as ViewDescriptorV1;
  if (typeof v.dataset !== 'string' || !(v.dataset in VIEW_DATASET_CATALOG))
    return { ok: false, errorMessage: COMPOSE_ERRORS.invalid_proposal };
  const policyErr = checkComposePolicyError({
    prompt,
    viewer,
    dataset: v.dataset,
    accessPolicy: options?.accessPolicy,
  });
  if (policyErr) return { ok: false, errorMessage: policyErr };
  const post = checkViewCreationClearance(
    { dataset: v.dataset, detailLevel: v.detailLevel },
    viewer,
  );
  if (!post.allowed) return { ok: false, errorMessage: clearanceError(post) };
  const rawRendered = viewDescriptorToRenderDescriptor(v);
  const safeMark = isMarkCompatibleWithDataset(rawRendered.dataset, rawRendered.mark)
    ? rawRendered.mark
    : allowedMarksForDataset(rawRendered.dataset)[0];
  const rendered: ViewRenderDescriptor =
    safeMark && safeMark !== rawRendered.mark ? { ...rawRendered, mark: safeMark } : rawRendered;
  const valueCheck = validateViewDescriptorValue(rendered);
  if ('reason' in valueCheck) return { ok: false, errorMessage: valueCheck.reason };
  return {
    ok: true,
    kind: 'view',
    descriptor: rendered,
    explanation,
    provenance,
  };
}

/** Invokes widget-compose for view proposals, verifies post-compose clearance, and normalizes the draft descriptor. */
export async function composeWidgetView(
  nonprofitId: string,
  tab: InstalledViewCard['tab'],
  prompt: string,
  viewer: CardViewer,
) {
  const res = await composeWidgetProposal(nonprofitId, tab, prompt, viewer, { kind: 'view' });
  if (!res.ok) {
    return {
      errorMessage: 'errorMessage' in res ? res.errorMessage : COMPOSE_ERRORS.invalid_proposal,
    };
  }
  return res.kind === 'view'
    ? { descriptor: res.descriptor, provenance: res.provenance, errorMessage: null }
    : { errorMessage: COMPOSE_ERRORS.invalid_proposal };
}

/** Persists a confirmed draft card to viewCardsApi and constructs its installed record. */
export async function saveCustomDraftCard(args: {
  readonly nonprofitId: string;
  readonly pageId: string | null;
  readonly tab: InstalledViewCard['tab'];
  readonly descriptor: ViewRenderDescriptor;
  readonly viewerScope: CustomViewScope;
  readonly provenance: WidgetProposalProvenance | null;
}) {
  const savePayload = viewDescriptorToSaveDescriptor(args.descriptor, args.tab);
  const res = await viewCardsApi.saveCustomCard({
    nonprofitId: args.nonprofitId,
    descriptor: savePayload,
    viewerScope: args.viewerScope,
    pageId: args.pageId,
    provenance: args.provenance,
  });
  if (res.error || !res.data)
    return { errorMessage: res.error?.message || 'The card could not be saved.' };
  return {
    errorMessage: null,
    cardKey: res.data.cardKey,
    savedItem: {
      installId: res.data.installId,
      cardKey: res.data.cardKey,
      templateId: res.data.templateId,
      authorNonprofitId: args.nonprofitId,
      addedBy: null,
      tab: args.tab,
      pageId: args.pageId,
      viewerScope: args.viewerScope,
      shared: false,
      descriptor: savePayload,
      createdAt: new Date().toISOString(),
    },
  };
}

/** Updates one installed card's viewer_scope via viewCardsApi, returning an error string if failed. */
export async function updateInstalledCardScope(
  nonprofitId: string,
  installId: string,
  viewerScope: CustomViewScope,
): Promise<string | null> {
  const res = await viewCardsApi.updateViewerScope(nonprofitId, installId, viewerScope);
  return res.error ? res.error.message : null;
}

/** Validates clearance and toggles public sharing for one custom template. */
export async function toggleInstalledCardShare(
  viewer: CardViewer,
  nonprofitId: string,
  templateId: string,
  shared: boolean,
): Promise<string | null> {
  const clearance = checkPublicShareClearance(viewer);
  if (!clearance.allowed) return clearanceError(clearance);
  const res = await viewCardsApi.publishSharedTemplate(nonprofitId, templateId, shared);
  return res.error ? res.error.message : null;
}
