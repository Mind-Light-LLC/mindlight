/**
 * ProgramSpineV1 — canonical structured spine for programs.
 * Keep field list aligned with `supabase/functions/_shared/programSpineV1.ts`.
 */

import { jurisdictionForOrg } from '@/lib/jurisdiction';

export const PROGRAM_SPINE_VERSION = 1 as const;

export type ProgramSpineKpiRow = {
  metric: string;
  target?: string | null;
  current?: string | null;
  baseline_date?: string | null;
  target_date?: string | null;
};

export type ProgramSpineBudgetLine = {
  id: string;
  category: string;
  amount: number;
  notes?: string | null;
};

export type ProgramSpineV1 = {
  version: typeof PROGRAM_SPINE_VERSION;
  programId: string;
  nonprofitId: string;
  spineRevision: number;
  profile: {
    name: string;
    tagline?: string | null;
    population?: string | null;
    problemStatement?: string | null;
    deliveryModel?: string | null;
  };
  outcomes: {
    kpis: ProgramSpineKpiRow[];
    lastMeasuredAt?: string | null;
  };
  budget: {
    currency: string;
    lines: ProgramSpineBudgetLine[];
    total: number;
  };
  beneficiaries: {
    servedCount: number;
    rosterCount: number;
    lastIntakeAt?: string | null;
  };
  campaigns: {
    primaryCampaignId?: string | null;
    linkedCampaignIds: string[];
  };
};

export type ProgramRowLike = {
  id: string;
  nonprofit_id: string;
  name?: string | null;
  description?: string | null;
  budget?: number | null;
  beneficiaries_served?: number | null;
  campaign_id?: string | null;
  kpis?: unknown;
  workspace_config?: unknown;
  country?: string | null;
  jurisdiction_code?: string | null;
  /**
   * The owning org row, joined via `nonprofits(jurisdiction_code, country)` on
   * the `nonprofit_programs` query. PostgREST returns this as an array. The
   * spine builder reaches the org's jurisdiction through it so a non-US org's
   * budget is never silently labeled USD. Callers that flatten jurisdiction
   * onto the row top level are also honored.
   */
  nonprofits?: Array<{ jurisdiction_code?: string | null; country?: string | null }> | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Resolve the owning org's country code for budget currency derivation.
 * `nonprofit_programs` carries no jurisdiction columns; the org's
 * `jurisdiction_code`/`country` live on `public.nonprofits` and reach the
 * spine via a PostgREST join (the nested `nonprofits` relation array) or by a
 * caller flattening them onto the row top level. Mirrors the edge helper.
 */
function orgCountryForSpine(row: ProgramRowLike): string | null {
  if (typeof row.jurisdiction_code === 'string' && row.jurisdiction_code.trim()) {
    return row.jurisdiction_code;
  }
  if (typeof row.country === 'string' && row.country.trim()) {
    return row.country;
  }
  const joined = Array.isArray(row.nonprofits) ? row.nonprofits : null;
  const org = joined && joined.length > 0 ? joined[0] : null;
  if (org) {
    if (typeof org.jurisdiction_code === 'string' && org.jurisdiction_code.trim()) {
      return org.jurisdiction_code;
    }
    if (typeof org.country === 'string' && org.country.trim()) {
      return org.country;
    }
  }
  return null;
}

function parseKpiRows(raw: unknown): ProgramSpineKpiRow[] {
  const obj = asRecord(raw);
  const targets = Array.isArray(obj?.targets) ? obj.targets : Array.isArray(raw) ? raw : [];
  return targets
    .slice(0, 32)
    .map((row) => {
      const r = asRecord(row);
      if (!r) return null;
      const metric =
        typeof r.metric === 'string'
          ? r.metric.trim()
          : typeof r.metricLabel === 'string'
            ? r.metricLabel.trim()
            : '';
      if (!metric) return null;
      return {
        metric,
        target:
          typeof r.target === 'string'
            ? r.target
            : typeof r.targetValue === 'string'
              ? r.targetValue
              : null,
        current: typeof r.current === 'string' ? r.current : null,
        baseline_date:
          typeof r.baseline_date === 'string'
            ? r.baseline_date
            : typeof r.baselineDate === 'string'
              ? r.baselineDate
              : null,
        target_date:
          typeof r.target_date === 'string'
            ? r.target_date
            : typeof r.targetDate === 'string'
              ? r.targetDate
              : null,
      };
    })
    .filter(Boolean) as ProgramSpineKpiRow[];
}

function parseBudgetLines(raw: unknown, fallbackTotal: number): ProgramSpineBudgetLine[] {
  const spine = asRecord(raw);
  const budget = asRecord(spine?.budget);
  const linesRaw = Array.isArray(budget?.lines) ? budget.lines : [];
  const lines = linesRaw
    .slice(0, 48)
    .map((line, idx) => {
      const l = asRecord(line);
      if (!l) return null;
      const category = typeof l.category === 'string' ? l.category.trim() : '';
      const amount = Number(l.amount);
      if (!category || !Number.isFinite(amount) || amount < 0) return null;
      return {
        id: typeof l.id === 'string' ? l.id : `line-${idx + 1}`,
        category,
        amount,
        notes: typeof l.notes === 'string' ? l.notes : null,
      };
    })
    .filter(Boolean) as ProgramSpineBudgetLine[];

  if (lines.length > 0) return lines;
  if (fallbackTotal > 0) {
    return [
      { id: 'general', category: 'General program budget', amount: fallbackTotal, notes: null },
    ];
  }
  return [];
}

function sumBudgetLines(lines: ProgramSpineBudgetLine[]): number {
  return Number(lines.reduce((s, l) => s + l.amount, 0).toFixed(2));
}

/** Lift spine from a nonprofit_programs row + workspace_config. */
export function buildProgramSpineFromRow(row: ProgramRowLike): ProgramSpineV1 {
  const wc = asRecord(row.workspace_config) ?? {};
  const stored = asRecord(wc.program_spine_v1);
  const wizardSpec = asRecord(wc.program_spec_v1);
  const revision =
    typeof stored?.spineRevision === 'number' && stored.spineRevision >= 0
      ? stored.spineRevision
      : 0;

  const budgetTotal = Number(row.budget) || 0;
  const lines = parseBudgetLines(stored, budgetTotal);
  const total = lines.length > 0 ? sumBudgetLines(lines) : budgetTotal;

  const linkedRaw = stored?.campaigns;
  const linkedObj = asRecord(linkedRaw);
  const linkedCampaignIds = Array.isArray(linkedObj?.linkedCampaignIds)
    ? linkedObj.linkedCampaignIds.filter((id) => typeof id === 'string')
    : [];

  const beneficiariesRaw = asRecord(stored?.beneficiaries);
  const servedCount = Number(row.beneficiaries_served) || 0;
  const rosterCount =
    typeof beneficiariesRaw?.rosterCount === 'number' ? beneficiariesRaw.rosterCount : servedCount;

  return {
    version: PROGRAM_SPINE_VERSION,
    programId: row.id,
    nonprofitId: row.nonprofit_id,
    spineRevision: revision,
    profile: {
      name: row.name?.trim() || 'Program',
      tagline:
        typeof stored?.profile === 'object'
          ? (asRecord(stored.profile)?.tagline as string)
          : (row.description?.slice(0, 120) ?? null),
      population:
        (asRecord(stored?.profile)?.population as string) ??
        (typeof wizardSpec?.population_served === 'string' ? wizardSpec.population_served : null),
      problemStatement:
        (asRecord(stored?.profile)?.problemStatement as string) ??
        (typeof wizardSpec?.problem_statement === 'string' ? wizardSpec.problem_statement : null),
      deliveryModel:
        (asRecord(stored?.profile)?.deliveryModel as string) ??
        (typeof wizardSpec?.activities_summary === 'string' ? wizardSpec.activities_summary : null),
    },
    outcomes: {
      kpis: parseKpiRows(row.kpis ?? wc.kpis_preview),
      lastMeasuredAt:
        typeof asRecord(stored?.outcomes)?.lastMeasuredAt === 'string'
          ? (asRecord(stored?.outcomes)?.lastMeasuredAt as string)
          : null,
    },
    budget: {
      currency:
        typeof asRecord(stored?.budget)?.currency === 'string'
          ? (asRecord(stored?.budget)?.currency as string)
          : jurisdictionForOrg({ jurisdiction_code: orgCountryForSpine(row) }).currency,
      lines,
      total,
    },
    beneficiaries: {
      servedCount,
      rosterCount,
      lastIntakeAt:
        typeof beneficiariesRaw?.lastIntakeAt === 'string' ? beneficiariesRaw.lastIntakeAt : null,
    },
    campaigns: {
      primaryCampaignId: row.campaign_id ?? null,
      linkedCampaignIds,
    },
  };
}

export function mergeSpineIntoWorkspaceConfig(
  existing: Record<string, unknown> | null | undefined,
  spine: ProgramSpineV1,
): Record<string, unknown> {
  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...existing } : {};
  base.program_spine_v1 = spine;
  return base;
}

export function bumpSpineRevision(spine: ProgramSpineV1): ProgramSpineV1 {
  return { ...spine, spineRevision: (spine.spineRevision || 0) + 1 };
}

export function programHasOutcomes(spine: ProgramSpineV1): boolean {
  return spine.outcomes.kpis.length > 0;
}

export function programHasBudget(spine: ProgramSpineV1): boolean {
  return spine.budget.total > 0 || spine.budget.lines.length > 0;
}

export type SpineCompletenessResult = {
  percent: number;
  missing: string[];
};

/** Score required spine fields for setup hub + overview health. */
export function spineCompletenessScore(spine: ProgramSpineV1): SpineCompletenessResult {
  const checks: Array<{ key: string; ok: boolean }> = [
    { key: 'Program name', ok: spine.profile.name.trim().length > 0 },
    { key: 'Population served', ok: Boolean(spine.profile.population?.trim()) },
    { key: 'Problem statement', ok: Boolean(spine.profile.problemStatement?.trim()) },
    { key: 'Outcomes & KPIs', ok: programHasOutcomes(spine) },
    { key: 'Budget lines', ok: programHasBudget(spine) },
    {
      key: 'Beneficiary count',
      ok: spine.beneficiaries.servedCount > 0 || spine.beneficiaries.rosterCount > 0,
    },
    {
      key: 'Linked campaign',
      ok:
        Boolean(spine.campaigns.primaryCampaignId) || spine.campaigns.linkedCampaignIds.length > 0,
    },
  ];

  const done = checks.filter((c) => c.ok).length;
  const missing = checks.filter((c) => !c.ok).map((c) => c.key);
  const percent = checks.length > 0 ? Math.round((done / checks.length) * 100) : 0;

  return { percent, missing };
}
