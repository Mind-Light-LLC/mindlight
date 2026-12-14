/**
 * ProgramSpineV1 — Edge mirror of src/lib/programSpineV1.ts
 */

import { isoMoneyForCountry } from './jurisdiction/iso4217.ts';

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
  outcomes: { kpis: ProgramSpineKpiRow[]; lastMeasuredAt?: string | null };
  budget: { currency: string; lines: ProgramSpineBudgetLine[]; total: number };
  beneficiaries: { servedCount: number; rosterCount: number; lastIntakeAt?: string | null };
  campaigns: { primaryCampaignId?: string | null; linkedCampaignIds: string[] };
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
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
        target: typeof r.target === 'string' ? r.target : null,
        current: typeof r.current === 'string' ? r.current : null,
        baseline_date: typeof r.baseline_date === 'string' ? r.baseline_date : null,
        target_date: typeof r.target_date === 'string' ? r.target_date : null,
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

/**
 * Resolve the owning org's country code for budget currency derivation.
 *
 * `nonprofit_programs` carries no jurisdiction columns; the org's
 * `jurisdiction_code`/`country` live on `public.nonprofits` and reach the
 * spine via a PostgREST join that lands on the row as a nested `nonprofits`
 * relation array. A caller that flattens the fields onto the row top level is
 * also honored, so the spine never silently defaults to USD for a non-US
 * org whose program row omits jurisdiction (the regression in commit 3a3d7f8,
 * where every caller queried the bare table).
 */
function orgCountryForSpine(row: Record<string, unknown>): string | null {
  if (typeof row.jurisdiction_code === 'string' && row.jurisdiction_code.trim()) {
    return row.jurisdiction_code;
  }
  if (typeof row.country === 'string' && row.country.trim()) {
    return row.country;
  }
  if (Array.isArray(row.nonprofits)) {
    const org = asRecord(row.nonprofits[0]);
    if (org) {
      if (typeof org.jurisdiction_code === 'string' && org.jurisdiction_code.trim()) {
        return org.jurisdiction_code;
      }
      if (typeof org.country === 'string' && org.country.trim()) {
        return org.country;
      }
    }
  }
  return null;
}

export function buildProgramSpineFromRow(row: Record<string, unknown>): ProgramSpineV1 {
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

  const linkedObj = asRecord(stored?.campaigns);
  const linkedCampaignIds = Array.isArray(linkedObj?.linkedCampaignIds)
    ? linkedObj.linkedCampaignIds.filter((id) => typeof id === 'string')
    : [];

  const beneficiariesRaw = asRecord(stored?.beneficiaries);
  const servedCount = Number(row.beneficiaries_served) || 0;
  const rosterCount =
    typeof beneficiariesRaw?.rosterCount === 'number' ? beneficiariesRaw.rosterCount : servedCount;

  return {
    version: PROGRAM_SPINE_VERSION,
    programId: String(row.id),
    nonprofitId: String(row.nonprofit_id),
    spineRevision: revision,
    profile: {
      name: typeof row.name === 'string' ? row.name.trim() || 'Program' : 'Program',
      tagline: (asRecord(stored?.profile)?.tagline as string | null) ?? null,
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
      lastMeasuredAt: (asRecord(stored?.outcomes)?.lastMeasuredAt as string | null) ?? null,
    },
    budget: {
      currency:
        (asRecord(stored?.budget)?.currency as string) ??
        isoMoneyForCountry(orgCountryForSpine(row))?.currency ??
        'USD',
      lines,
      total,
    },
    beneficiaries: {
      servedCount,
      rosterCount,
      lastIntakeAt: (beneficiariesRaw?.lastIntakeAt as string | null) ?? null,
    },
    campaigns: {
      primaryCampaignId: (row.campaign_id as string) ?? null,
      linkedCampaignIds,
    },
  };
}

export function bumpSpineRevision(spine: ProgramSpineV1): ProgramSpineV1 {
  return { ...spine, spineRevision: (spine.spineRevision || 0) + 1 };
}

export function buildSpineContextPack(spine: ProgramSpineV1): string {
  const kpiLines = spine.outcomes.kpis
    .map(
      (k) =>
        `- ${k.metric}: target ${k.target ?? 'TBD'}${k.current ? `, current ${k.current}` : ''}`,
    )
    .join('\n');
  const budgetLines = spine.budget.lines
    .map((l) => `- ${l.category}: $${l.amount.toLocaleString()}`)
    .join('\n');
  return [
    `Program: ${spine.profile.name}`,
    spine.profile.population ? `Population: ${spine.profile.population}` : '',
    spine.profile.problemStatement ? `Problem: ${spine.profile.problemStatement}` : '',
    spine.profile.deliveryModel ? `Delivery: ${spine.profile.deliveryModel}` : '',
    `Beneficiaries served: ${spine.beneficiaries.servedCount}`,
    `Budget total: $${spine.budget.total.toLocaleString()} ${spine.budget.currency}`,
    budgetLines ? `Budget lines:\n${budgetLines}` : '',
    kpiLines ? `KPIs:\n${kpiLines}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
