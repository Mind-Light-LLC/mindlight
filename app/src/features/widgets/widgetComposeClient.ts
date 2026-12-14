import { api, widgetCreationApi, widgetLayoutApi, widgetProgramBindingApi } from '@api';
import type {
  BuilderDescriptor,
  BuilderKind,
  BuilderProvenance,
  BuilderTab,
  ProposalOutcome,
  SaveOutcome,
  SaveWidgetInput,
} from '@features/widget-builder';
import {
  canCreateCustomWidget,
  canUseWidgetLevel,
  getWidgetTierLimits,
  type WidgetAutonomyLevel,
} from '@lib/tierLimits';
import type { WidgetLevel } from './widgetTypes';

export interface WidgetPlanMeta {
  planType: string;
  planLabel: string;
  includedUnits: number | null;
  canUseLevel: (level: WidgetLevel) => boolean;
  canRunTask: (units: 1 | 4) => boolean;
  canBuildCustom: (currentCustomCount: number) => boolean;
}

const PLAN_LABELS: Record<string, string> = {
  free: 'Free',
  discovery: 'Free',
  plus: 'Plus',
  pro: 'Pro',
  verified: 'Verified',
  verified_partner: 'Verified',
  pro_max: 'Verified',
  os: 'Verified',
  enterprise: 'Enterprise',
};

export function resolveWidgetPlanMeta(
  planType?: string | null,
  includedUnits?: number | null,
  planName?: string | null,
): WidgetPlanMeta {
  const normalized = (planType ?? '').trim().toLowerCase();
  const hasExplicitPlan = normalized.length > 0;
  const effectivePlan = hasExplicitPlan ? normalized : 'pro';
  const limits = getWidgetTierLimits(effectivePlan);
  const derivedUnits = Number.isFinite(limits.monthlyTaskUnits) ? limits.monthlyTaskUnits : null;

  return {
    planType: effectivePlan,
    planLabel: planName ?? (hasExplicitPlan ? (PLAN_LABELS[normalized] ?? 'Free') : null) ?? '',
    includedUnits:
      includedUnits !== undefined ? includedUnits : hasExplicitPlan ? derivedUnits : null,
    canUseLevel: (level: WidgetLevel) =>
      canUseWidgetLevel(effectivePlan, level as WidgetAutonomyLevel),
    canRunTask: (units: 1 | 4) => (units === 4 ? limits.canRunLargeTasks : true),
    canBuildCustom: (currentCustomCount: number) =>
      canCreateCustomWidget(effectivePlan, currentCustomCount),
  };
}

const COMPOSE_ERROR_COPY: Record<string, string> = {
  widgets_off: 'Custom widget creation is not enabled for this organization yet.',
  quota_exhausted: 'Your monthly Phil credit allowance is used up.',
  forbidden: 'Only an active member of this organization can draft a widget.',
  unauthorized: 'Sign in again to draft a widget with Phil.',
  role_no_access: 'Your role does not have permission to view those records.',
  role_summary_only: 'Your role can view aggregate totals here, not individual record detail.',
  invalid_request: 'Describe what the widget should do in a few words.',
  invalid_proposal: 'Phil returned an incomplete draft. Try rephrasing your request.',
  provider_unavailable: 'Phil is temporarily busy. Please try again in a moment.',
  usage_unavailable: 'Could not record Phil usage for this workspace. Please try again.',
  unavailable: 'Phil could not reach the widget composer right now. Please try again.',
};

const GENERIC_NON_2XX_MESSAGE = 'Edge Function returned a non-2xx status code';

interface ComposeResponseBody {
  ok?: boolean;
  error?: string;
  title?: string;
  detail?: string;
  descriptor?: BuilderDescriptor;
  provenance?: BuilderProvenance;
}

async function unwrapComposeResponseBody(
  data: ComposeResponseBody | null | undefined,
  error: unknown,
): Promise<ComposeResponseBody | null> {
  if (data) return data;
  if (!error || typeof error !== 'object' || !('context' in error)) return null;
  const ctx = (error as { readonly context?: unknown }).context;
  if (!ctx || typeof ctx !== 'object' || typeof (ctx as Response).json !== 'function') return null;
  try {
    const res = ctx as Response;
    const readable = typeof res.clone === 'function' ? res.clone() : res;
    const parsed: unknown = await readable.json();
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as ComposeResponseBody)
      : null;
  } catch {
    return null;
  }
}

export async function proposeWidgetWithPhil(
  nonprofitId: string,
  input: { tab: BuilderTab; kind: BuilderKind; prompt: string },
): Promise<ProposalOutcome> {
  try {
    const response = await api.supabase.functions.invoke<ComposeResponseBody>('widget-compose', {
      body: {
        nonprofitId,
        tab: input.tab,
        kind: input.kind,
        prompt: input.prompt,
      },
    });
    const payload = await unwrapComposeResponseBody(response.data, response.error);
    if (response.error || !payload?.ok || !payload.descriptor || !payload.provenance) {
      if (payload?.title && payload?.detail) {
        return { ok: false, error: `${payload.title}. ${payload.detail}` };
      }
      if (payload?.detail) return { ok: false, error: payload.detail };
      const code = typeof payload?.error === 'string' ? payload.error : '';
      const rawErr =
        typeof response.error?.message === 'string' &&
        response.error.message.trim() !== GENERIC_NON_2XX_MESSAGE
          ? response.error.message.trim()
          : '';
      return {
        ok: false,
        error:
          COMPOSE_ERROR_COPY[code] ??
          (rawErr || 'Phil could not draft that widget right now. Nothing was saved.'),
      };
    }
    return {
      ok: true,
      proposal: {
        descriptor: payload.descriptor,
        provenance: payload.provenance,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Phil could not reach the widget composer. Nothing was saved.',
    };
  }
}

export async function saveBuiltWidget(
  nonprofitId: string,
  tab: BuilderTab,
  input: SaveWidgetInput,
): Promise<SaveOutcome> {
  const created = await widgetCreationApi.create({
    nonprofitId,
    descriptor: input.descriptor,
    provenance: input.provenance,
  });
  if (created.error || !created.data) {
    return {
      ok: false,
      error: created.error?.message ?? 'The widget template could not be saved.',
    };
  }

  const level: WidgetLevel =
    input.descriptor.kind === 'task' ? input.descriptor.defaultLevel : 'suggest';
  const placed =
    input.pageId !== null && typeof widgetLayoutApi.installOnPage === 'function'
      ? await widgetLayoutApi.installOnPage(
          nonprofitId,
          created.data.templateId,
          tab,
          input.pageId,
          level,
        )
      : await widgetLayoutApi.install(nonprofitId, created.data.templateId, tab, level);

  if (placed.error || !placed.data) {
    return {
      ok: false,
      error: placed.error?.message ?? 'The widget was saved, but could not be placed on this page.',
    };
  }

  if (input.programId && typeof widgetProgramBindingApi?.bind === 'function') {
    const bound = await widgetProgramBindingApi.bind(placed.data.id, nonprofitId, input.programId);
    if (bound.error) {
      return {
        ok: false,
        error:
          bound.error.message || 'The widget was placed, but could not be linked to that program.',
      };
    }
  }

  return { ok: true };
}
