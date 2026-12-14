// ═══════════════════════════════════════════════════════════════════════════════
// TIER LIMITS — Runtime over manifest (data: src/config/tier-limits.manifest.json)
// ═══════════════════════════════════════════════════════════════════════════════
//
// How to change caps: edit the manifest first, then getTierLimits / meetsTierRequirement
// pick up the change. For product context and map exclusion, see:
//   docs/product/PLAN_TIERS_AND_SERVICES.md
//   docs/product/TIER_LOGIC_FOR_AGENTS.md
//
// Phil daily/monthly rules may also use nonprofits.ai_policy + Postgres
// (resolve_nonprofit_phil_quota_params, claim_agent_credit); use server
// effective_tier when showing enforcement in workspace.

import manifest from '@config/tier-limits.manifest.json';

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

function normalizeUnlimited<T extends JsonValue>(v: T): T {
  if (v === 'unlimited') return Number.POSITIVE_INFINITY as T;
  if (Array.isArray(v)) return v.map((x) => normalizeUnlimited(x as JsonValue)) as T;
  if (v && typeof v === 'object' && v.constructor === Object) {
    return Object.fromEntries(
      Object.entries(v as Record<string, JsonValue>).map(([k, val]) => [
        k,
        normalizeUnlimited(val as JsonValue),
      ]),
    ) as T;
  }
  return v;
}

const _limits = normalizeUnlimited(manifest.limits) as Record<string, Record<string, unknown>>;

/** Resolves legacy plan_type strings to a canonical tier key (free | pro | verified). */
const resolveAlias = (planType: string | null | undefined): string => {
  const p = (planType || 'free').trim();
  if (!p) return 'free';
  const mapped = (manifest.aliases as Record<string, string>)[p];
  if (mapped) return mapped;
  if (_limits[p]) return p;
  return 'free';
};

const _buildTierLimits = (): Record<string, Record<string, unknown>> => {
  const out: Record<string, Record<string, unknown>> = { ..._limits };
  const aliases = manifest.aliases as Record<string, string>;
  for (const [alias, target] of Object.entries(aliases)) {
    if (out[target]) {
      out[alias] = out[target];
    }
  }
  return out;
};

export const TIER_LIMITS = _buildTierLimits() as Record<string, any>;

/**
 * @param {string|null} planType — e.g. 'free', 'pro', 'verified' or a legacy alias
 */
export const getTierLimits = (planType: string | null | undefined) => {
  const key = resolveAlias(planType);
  return TIER_LIMITS[key] || TIER_LIMITS.free;
};

/**
 * @param currentTier — the user's current plan (or alias)
 * @param requiredTier — minimum tier name (e.g. 'pro', 'verified')
 */
export const meetsTierRequirement = (currentTier: string, requiredTier: string) => {
  const rank = manifest.tierRank as Record<string, number>;
  const c = rank[resolveAlias(currentTier)] ?? 0;
  const r = rank[resolveAlias(requiredTier)] ?? 0;
  return c >= r;
};

export const TIER_MANIFEST = manifest;

/** Tier-only Phil memory byte cap from manifest (excludes org `phil_memory_addon_bytes`; use Edge quota status for effective cap). */
export const getPhilMemoryTierQuotaBytes = (planType: string | null | undefined): number => {
  const limits = getTierLimits(planType) as Record<string, unknown>;
  const raw = limits.philMemory as Record<string, unknown> | undefined;
  const maxBytes = raw?.maxBytes;
  if (maxBytes === 'unlimited' || maxBytes === Number.POSITIVE_INFINITY) {
    return Number.POSITIVE_INFINITY;
  }
  if (typeof maxBytes === 'number' && Number.isFinite(maxBytes)) {
    return maxBytes;
  }
  return 1048576;
};

export type WidgetAutonomyLevel = 'suggest' | 'approve' | 'auto';

export interface WidgetTierLimits {
  customMax: number;
  canCreateCustom: boolean;
  canInstallShared: boolean;
  canInstallKits: boolean;
  canAuthorKits: boolean;
  allowedLevels: WidgetAutonomyLevel[];
  monthlyTaskUnits: number;
  canRunLargeTasks: boolean;
}

export interface ProWorkflowLimits {
  form990Prep: boolean;
  auditPackets: boolean;
  fullGrantReports: boolean;
  donorIntelligence: boolean;
}

export const getWidgetTierLimits = (planType: string | null | undefined): WidgetTierLimits => {
  const limits = getTierLimits(planType) as Record<string, unknown>;
  const raw = (limits.widgets ?? {}) as Record<string, unknown>;
  const customMax =
    raw.customMax === 'unlimited' || raw.customMax === Number.POSITIVE_INFINITY
      ? Number.POSITIVE_INFINITY
      : typeof raw.customMax === 'number'
        ? raw.customMax
        : 0;
  const monthlyTaskUnits =
    raw.monthlyTaskUnits === 'unlimited' || raw.monthlyTaskUnits === Number.POSITIVE_INFINITY
      ? Number.POSITIVE_INFINITY
      : typeof raw.monthlyTaskUnits === 'number'
        ? raw.monthlyTaskUnits
        : 0;
  const allowedLevels = Array.isArray(raw.allowedLevels)
    ? raw.allowedLevels.filter(
        (l): l is WidgetAutonomyLevel => l === 'suggest' || l === 'approve' || l === 'auto',
      )
    : (['suggest'] as WidgetAutonomyLevel[]);
  return {
    customMax,
    canCreateCustom: raw.canCreateCustom === true,
    canInstallShared: raw.canInstallShared === true,
    canInstallKits: raw.canInstallKits === true,
    canAuthorKits: raw.canAuthorKits === true,
    allowedLevels,
    monthlyTaskUnits,
    canRunLargeTasks: raw.canRunLargeTasks === true,
  };
};

export const getProWorkflowLimits = (planType: string | null | undefined): ProWorkflowLimits => {
  const limits = getTierLimits(planType) as Record<string, unknown>;
  const raw = (limits.proWorkflows ?? {}) as Record<string, unknown>;
  return {
    form990Prep: raw.form990Prep === true,
    auditPackets: raw.auditPackets === true,
    fullGrantReports: raw.fullGrantReports === true,
    donorIntelligence: raw.donorIntelligence === true,
  };
};

export const canUseWidgetLevel = (
  planType: string | null | undefined,
  level: WidgetAutonomyLevel,
): boolean => {
  if (level === 'suggest') return true;
  return getWidgetTierLimits(planType).allowedLevels.includes(level);
};

export const canCreateCustomWidget = (
  planType: string | null | undefined,
  currentCustomCount = 0,
): boolean => {
  const limits = getWidgetTierLimits(planType);
  if (!limits.canCreateCustom) return false;
  return currentCustomCount < limits.customMax;
};
