/**
 * Unified 3-Tier Organization Search Engine for Mind Light Network.
 *
 * Merges Tier 1 (on_platform_verified), Tier 2 (irs_990_scout), and
 * Tier 3 (web_fallback) across nonprofits, foundations, and corporations.
 * Pure and dependency-injected via UnifiedOrgSearchPorts.
 */

export type OrgStakeholderType = 'nonprofit' | 'foundation' | 'corporation';
export type OrgSearchSourceTier = 'on_platform_verified' | 'irs_990_scout' | 'web_fallback';
export type OrgSearchAction = 'request_data_room' | 'view_public_profile' | 'send_warm_intro';
export type OrgBudgetBand =
  'under_250k' | '250k_to_1m' | '1m_to_5m' | '5m_to_25m' | 'over_25m' | 'unknown';

export interface UnifiedOrgSearchQuery {
  query?: string;
  orgTypes?: readonly OrgStakeholderType[];
  cause?: string;
  state?: string;
  city?: string;
  budgetBand?: OrgBudgetBand;
  onPlatformOnly?: boolean;
  minResults?: number;
  limit?: number;
}

export interface OrgSearchCandidate {
  id: string;
  name: string;
  orgType: OrgStakeholderType;
  ein?: string | null;
  causeAreas?: readonly string[];
  city?: string | null;
  state?: string | null;
  missionSummary?: string | null;
  websiteUrl?: string | null;
  annualBudgetUsd?: number | null;
  budgetBand?: OrgBudgetBand | null;
  organizationId?: string | null;
  publicProfileAvailable?: boolean;
  dataRoomAvailable?: boolean;
  relevanceScore?: number;
  provenanceLabel?: string;
  irsFilingYear?: number | null;
  nteeCode?: string | null;
}

export interface UnifiedOrgSearchResult {
  id: string;
  organizationId: string | null;
  name: string;
  orgType: OrgStakeholderType;
  ein: string | null;
  causeAreas: string[];
  city: string | null;
  state: string | null;
  missionSummary: string | null;
  websiteUrl: string | null;
  annualBudgetUsd: number | null;
  budgetBand: OrgBudgetBand;
  sourceTier: OrgSearchSourceTier;
  onPlatform: boolean;
  action: OrgSearchAction;
  relevanceScore: number;
  provenanceLabel: string;
  irsFilingYear: number | null;
  nteeCode: string | null;
  upgradedFromShadow: boolean;
}

export type OrgSearchPort = (
  query: UnifiedOrgSearchQuery,
) => Promise<readonly OrgSearchCandidate[]> | readonly OrgSearchCandidate[];

export interface UnifiedOrgSearchPorts {
  queryOnPlatform: OrgSearchPort;
  query990Scout: OrgSearchPort;
  queryWebFallback?: OrgSearchPort;
}

export interface UnifiedOrgSearchResponse {
  results: UnifiedOrgSearchResult[];
  tierCounts: Record<OrgSearchSourceTier, number>;
  usedWebFallback: boolean;
  totalBeforeLimit: number;
}

export interface TierCandidateBuckets {
  onPlatform: readonly OrgSearchCandidate[];
  scout990: readonly OrgSearchCandidate[];
  webFallback: readonly OrgSearchCandidate[];
}

export const DEFAULT_MIN_RESULTS = 5;
export const DEFAULT_SEARCH_LIMIT = 25;

const TIER_PRIORITY: Readonly<Record<OrgSearchSourceTier, number>> = {
  on_platform_verified: 0,
  irs_990_scout: 1,
  web_fallback: 2,
};

const DEFAULT_PROVENANCE: Readonly<Record<OrgSearchSourceTier, string>> = {
  on_platform_verified: 'Mind Light Verified',
  irs_990_scout: 'IRS 990 / Scout',
  web_fallback: 'Live Web Discovery',
};

const LEGAL_SUFFIX_RE = /\b(incorporated|inc|corporation|corp|limited|ltd|llc|company|co)\b/g;

/** Normalizes a US EIN to 9 digits, or returns null when absent or invalid. */
export function normalizeEin(ein: string | null | undefined): string | null {
  if (!ein) return null;
  const digits = ein.replace(/\D/g, '');
  return digits.length === 9 ? digits : null;
}

/** Builds a normalized deduplication key from organization name and state. */
export function normalizeOrgNameKey(name: string, state: string | null | undefined): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const stripped = base.replace(LEGAL_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
  const normalizedState = (state ?? '').trim().toLowerCase();
  return `${stripped.length > 0 ? stripped : base}::${normalizedState}`;
}

/** Derives a canonical budget band from an explicit band or annual USD budget. */
export function deriveBudgetBand(
  annualBudgetUsd: number | null | undefined,
  explicitBand?: OrgBudgetBand | null,
): OrgBudgetBand {
  if (explicitBand && explicitBand !== 'unknown') return explicitBand;
  if (
    typeof annualBudgetUsd !== 'number' ||
    !Number.isFinite(annualBudgetUsd) ||
    annualBudgetUsd < 0
  ) {
    return 'unknown';
  }
  if (annualBudgetUsd < 250_000) return 'under_250k';
  if (annualBudgetUsd < 1_000_000) return '250k_to_1m';
  if (annualBudgetUsd < 5_000_000) return '1m_to_5m';
  if (annualBudgetUsd < 25_000_000) return '5m_to_25m';
  return 'over_25m';
}

/** Maps a source tier and candidate flags to the primary UI action affordance. */
export function resolveOrgAction(
  sourceTier: OrgSearchSourceTier,
  candidate: Pick<OrgSearchCandidate, 'dataRoomAvailable' | 'publicProfileAvailable'>,
): OrgSearchAction {
  if (sourceTier !== 'on_platform_verified') return 'send_warm_intro';
  if (candidate.dataRoomAvailable === false && candidate.publicProfileAvailable === true) {
    return 'view_public_profile';
  }
  return 'request_data_room';
}

function normalizeText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function computeRelevanceScore(
  candidate: OrgSearchCandidate,
  queryText: string | undefined,
): number {
  const raw = candidate.relevanceScore;
  const base =
    typeof raw === 'number' && Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.5;
  const tokens = (queryText ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return base;
  const haystack = [
    candidate.name,
    candidate.ein ?? '',
    candidate.missionSummary ?? '',
    ...(candidate.causeAreas ?? []),
    candidate.city ?? '',
    candidate.state ?? '',
  ]
    .join(' ')
    .toLowerCase();
  const matched = tokens.filter((t) => haystack.includes(t)).length;
  return Math.min(1, Number((base + (matched / tokens.length) * 0.2).toFixed(4)));
}

function toResult(
  candidate: OrgSearchCandidate,
  sourceTier: OrgSearchSourceTier,
  queryText: string | undefined,
): UnifiedOrgSearchResult {
  const state = normalizeText(candidate.state);
  const annualBudgetUsd =
    typeof candidate.annualBudgetUsd === 'number' && Number.isFinite(candidate.annualBudgetUsd)
      ? candidate.annualBudgetUsd
      : null;

  return {
    id: candidate.id,
    organizationId:
      sourceTier === 'on_platform_verified'
        ? (candidate.organizationId ?? candidate.id)
        : (candidate.organizationId ?? null),
    name: candidate.name.trim(),
    orgType: candidate.orgType,
    ein: normalizeEin(candidate.ein),
    causeAreas: dedupeStrings(candidate.causeAreas ?? []),
    city: normalizeText(candidate.city),
    state: state ? state.toUpperCase() : null,
    missionSummary: normalizeText(candidate.missionSummary),
    websiteUrl: normalizeText(candidate.websiteUrl),
    annualBudgetUsd,
    budgetBand: deriveBudgetBand(annualBudgetUsd, candidate.budgetBand),
    sourceTier,
    onPlatform: sourceTier === 'on_platform_verified',
    action: resolveOrgAction(sourceTier, candidate),
    relevanceScore: computeRelevanceScore(candidate, queryText),
    provenanceLabel: candidate.provenanceLabel?.trim() || DEFAULT_PROVENANCE[sourceTier],
    irsFilingYear:
      typeof candidate.irsFilingYear === 'number' && Number.isFinite(candidate.irsFilingYear)
        ? candidate.irsFilingYear
        : null,
    nteeCode: normalizeText(candidate.nteeCode),
    upgradedFromShadow: false,
  };
}

function enrichExistingResult(
  existing: UnifiedOrgSearchResult,
  incoming: UnifiedOrgSearchResult,
): UnifiedOrgSearchResult {
  const mergedBudget = existing.annualBudgetUsd ?? incoming.annualBudgetUsd;
  return {
    ...existing,
    ein: existing.ein ?? incoming.ein,
    causeAreas: dedupeStrings([...existing.causeAreas, ...incoming.causeAreas]),
    city: existing.city ?? incoming.city,
    state: existing.state ?? incoming.state,
    missionSummary: existing.missionSummary ?? incoming.missionSummary,
    websiteUrl: existing.websiteUrl ?? incoming.websiteUrl,
    annualBudgetUsd: mergedBudget,
    budgetBand:
      existing.budgetBand !== 'unknown'
        ? existing.budgetBand
        : deriveBudgetBand(mergedBudget, incoming.budgetBand),
    irsFilingYear: existing.irsFilingYear ?? incoming.irsFilingYear,
    nteeCode: existing.nteeCode ?? incoming.nteeCode,
    relevanceScore: Math.max(existing.relevanceScore, incoming.relevanceScore),
    upgradedFromShadow:
      existing.upgradedFromShadow ||
      (existing.sourceTier === 'on_platform_verified' &&
        incoming.sourceTier !== 'on_platform_verified'),
  };
}

/** Checks whether a merged result satisfies all structured query filters. */
export function matchesSearchFilters(
  result: UnifiedOrgSearchResult,
  query: UnifiedOrgSearchQuery,
): boolean {
  if (query.onPlatformOnly && !result.onPlatform) return false;
  if (query.orgTypes && query.orgTypes.length > 0 && !query.orgTypes.includes(result.orgType)) {
    return false;
  }
  const targetState = normalizeText(query.state);
  if (targetState && (result.state ?? '').toUpperCase() !== targetState.toUpperCase()) return false;
  const targetCity = normalizeText(query.city);
  if (targetCity && (result.city ?? '').toLowerCase() !== targetCity.toLowerCase()) return false;
  const targetCause = normalizeText(query.cause)?.toLowerCase();
  if (targetCause && !result.causeAreas.some((c) => c.toLowerCase().includes(targetCause))) {
    return false;
  }
  if (
    query.budgetBand &&
    query.budgetBand !== 'unknown' &&
    result.budgetBand !== query.budgetBand
  ) {
    return false;
  }
  return true;
}

/** Deterministic comparator: Tier 1 > Tier 2 > Tier 3, then relevance desc, then name asc. */
export function compareOrgSearchResults(
  a: UnifiedOrgSearchResult,
  b: UnifiedOrgSearchResult,
): number {
  const tierDiff = TIER_PRIORITY[a.sourceTier] - TIER_PRIORITY[b.sourceTier];
  if (tierDiff !== 0) return tierDiff;
  if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
  const nameDiff = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  return nameDiff !== 0 ? nameDiff : a.id.localeCompare(b.id, 'en');
}

/** Merges, deduplicates, filters, and deterministically ranks candidates across all 3 tiers. */
export function mergeAndRankOrgResults(
  buckets: TierCandidateBuckets,
  query: UnifiedOrgSearchQuery,
): UnifiedOrgSearchResult[] {
  const merged: UnifiedOrgSearchResult[] = [];
  const byEin = new Map<string, number>();
  const byNameState = new Map<string, number>();

  const ingest = (
    candidates: readonly OrgSearchCandidate[],
    sourceTier: OrgSearchSourceTier,
  ): void => {
    for (const candidate of candidates) {
      if (!candidate.name?.trim()) continue;
      const item = toResult(candidate, sourceTier, query.query);
      const nameKey = normalizeOrgNameKey(item.name, item.state);
      const existingIdx =
        (item.ein !== null ? byEin.get(item.ein) : undefined) ?? byNameState.get(nameKey);

      if (existingIdx !== undefined) {
        const updated = enrichExistingResult(merged[existingIdx], item);
        merged[existingIdx] = updated;
        if (updated.ein !== null && !byEin.has(updated.ein)) byEin.set(updated.ein, existingIdx);
        const updatedKey = normalizeOrgNameKey(updated.name, updated.state);
        if (!byNameState.has(updatedKey)) byNameState.set(updatedKey, existingIdx);
      } else {
        const idx = merged.length;
        merged.push(item);
        if (item.ein !== null) byEin.set(item.ein, idx);
        byNameState.set(nameKey, idx);
      }
    }
  };

  ingest(buckets.onPlatform, 'on_platform_verified');
  ingest(buckets.scout990, 'irs_990_scout');
  ingest(buckets.webFallback, 'web_fallback');

  return merged.filter((item) => matchesSearchFilters(item, query)).sort(compareOrgSearchResults);
}

/** Executes the 3-tier unified organization search using dependency-injected ports. */
export async function runUnifiedOrgSearch(
  query: UnifiedOrgSearchQuery,
  ports: UnifiedOrgSearchPorts,
): Promise<UnifiedOrgSearchResponse> {
  const minResults =
    typeof query.minResults === 'number' && Number.isFinite(query.minResults)
      ? Math.max(0, Math.floor(query.minResults))
      : DEFAULT_MIN_RESULTS;
  const limit =
    typeof query.limit === 'number' && Number.isFinite(query.limit)
      ? Math.max(1, Math.floor(query.limit))
      : DEFAULT_SEARCH_LIMIT;
  const onPlatformOnly = query.onPlatformOnly === true;

  const [onPlatform, scout990] = onPlatformOnly
    ? [await ports.queryOnPlatform(query), [] as readonly OrgSearchCandidate[]]
    : await Promise.all([ports.queryOnPlatform(query), ports.query990Scout(query)]);

  let allRanked = mergeAndRankOrgResults({ onPlatform, scout990, webFallback: [] }, query);
  let usedWebFallback = false;

  if (!onPlatformOnly && allRanked.length < minResults && ports.queryWebFallback) {
    const webFallback = await ports.queryWebFallback(query);
    usedWebFallback = true;
    allRanked = mergeAndRankOrgResults({ onPlatform, scout990, webFallback }, query);
  }

  const results = allRanked.slice(0, limit);
  const tierCounts: Record<OrgSearchSourceTier, number> = {
    on_platform_verified: 0,
    irs_990_scout: 0,
    web_fallback: 0,
  };
  for (const item of results) {
    tierCounts[item.sourceTier] += 1;
  }

  return { results, tierCounts, usedWebFallback, totalBeforeLimit: allRanked.length };
}
