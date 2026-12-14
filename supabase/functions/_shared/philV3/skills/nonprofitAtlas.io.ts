/**
 * Phil global Nonprofit Atlas typed io + pure helpers (Edge / Deno runtime).
 */
import type { PhilV3Citation } from '../citation.ts';

export const NONPROFIT_ATLAS_CAPS = {
  topK: 4,
  topKMax: 6,
  snippetMax: 480,
  queryMax: 4000,
} as const;
export const ATLAS_OPERATING_SCALES = ['local', 'regional', 'national', 'global'] as const;
export type AtlasOperatingScale = (typeof ATLAS_OPERATING_SCALES)[number];

export interface NonprofitAtlasHit {
  nonprofitId: string;
  name: string;
  ein: string;
  registrationNumber: string;
  country: string;
  category: string;
  nteeCode: string;
  city: string;
  state: string;
  postalCode: string;
  serviceArea: string;
  operatingScale: string;
  operatingScaleRationale: string;
  missionStatement: string;
  description: string;
  issue: string;
  solution: string;
  aiImpactSummary: string;
  discoveryTags: readonly string[];
  primaryBeneficiaries: readonly string[];
  isDirectService: boolean | null;
  startupStage: string;
  estimatedBudgetTier: string;
  estimatedStaffTier: string;
  revenue: number | null;
  expenses: number | null;
  assets: number | null;
  foundedYear: number | null;
  websiteUrl: string;
  executiveDirectorName: string;
  transparencyTier: string;
  dataSources: Readonly<Record<string, string>>;
  summarySnippet: string;
  score: number;
}

export interface NonprofitAtlasArgs {
  query?: string;
  ein?: string;
  registrationNumber?: string;
  country?: string;
  state?: string;
  city?: string;
  category?: string;
  nteeCode?: string;
  operatingScale?: string;
  serviceArea?: string;
  minRevenue?: number;
  maxRevenue?: number;
  isDirectService?: boolean;
  topK?: number;
}

export interface NonprofitAtlasPort {
  retrieve(args: NonprofitAtlasArgs): Promise<NonprofitAtlasHit[]>;
}

export type AtlasSummaryFields = Partial<
  Pick<
    NonprofitAtlasHit,
    | 'name'
    | 'missionStatement'
    | 'description'
    | 'aiImpactSummary'
    | 'issue'
    | 'solution'
    | 'operatingScale'
    | 'operatingScaleRationale'
    | 'serviceArea'
    | 'city'
    | 'state'
    | 'country'
  >
>;

export const clampAtlasTopK = (requested: number | undefined): number =>
  requested === undefined || !Number.isFinite(requested)
    ? NONPROFIT_ATLAS_CAPS.topK
    : Math.min(NONPROFIT_ATLAS_CAPS.topKMax, Math.max(1, Math.floor(requested)));

export const clampAtlasScore = (score: number): number =>
  !Number.isFinite(score) || score < 0.01 ? 0.01 : score > 1 ? 1 : score;

export function boundAtlasSnippet(value: string): string {
  const cleaned = value
    .replace(/\s*\u2014\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > NONPROFIT_ATLAS_CAPS.snippetMax
    ? cleaned.slice(0, NONPROFIT_ATLAS_CAPS.snippetMax).trimEnd()
    : cleaned;
}

export const normalizeEinDigits = (value: string | undefined): string =>
  typeof value === 'string' ? value.replace(/\D+/g, '') : '';

export function normalizeAtlasOperatingScale(
  value: string | undefined,
): AtlasOperatingScale | null {
  const norm = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (ATLAS_OPERATING_SCALES as readonly string[]).includes(norm)
    ? (norm as AtlasOperatingScale)
    : null;
}

export function buildAtlasSummarySnippet(f: AtlasSummaryFields): string {
  const [m, d, imp, iss, sol, sc, rat, sa] = [
    f.missionStatement,
    f.description,
    f.aiImpactSummary,
    f.issue,
    f.solution,
    f.operatingScale,
    f.operatingScaleRationale,
    f.serviceArea,
  ].map((v) => (v ?? '').trim());
  const parts = [m, d !== m ? d : '', imp !== m && imp !== d ? imp : ''].filter(Boolean);
  if (parts.length === 0 && (iss || sol)) parts.push([iss, sol].filter(Boolean).join(' '));
  if (sc) parts.push(rat ? `Scale: ${sc} (${rat})` : `Scale: ${sc}`);
  else if (sa) parts.push(`Service area: ${sa}`);
  return boundAtlasSnippet(parts.join(' | '));
}

export function atlasSourceLabel(
  hit: Pick<
    NonprofitAtlasHit,
    'name' | 'ein' | 'registrationNumber' | 'city' | 'state' | 'country'
  >,
): string {
  const base = hit.name.replace(/\s*\u2014\s*/g, ' - ').trim() || 'Nonprofit Atlas';
  const idTag = hit.ein.trim()
    ? `EIN ${hit.ein.trim()}`
    : hit.registrationNumber.trim()
      ? `Reg ${hit.registrationNumber.trim()}`
      : '';
  const loc = [hit.city.trim(), hit.state.trim() || hit.country.trim()].filter(Boolean).join(', ');
  const quals = [idTag, loc].filter(Boolean);
  return quals.length > 0 ? `${base} (${quals.join(', ')})` : base;
}

export const atlasCitation = (
  hit: Pick<NonprofitAtlasHit, 'nonprofitId'>,
  field?: string,
): Extract<PhilV3Citation, { kind: 'nonprofit' }> =>
  typeof field === 'string' && field.trim()
    ? { kind: 'nonprofit', nonprofitId: hit.nonprofitId, field: field.trim() }
    : { kind: 'nonprofit', nonprofitId: hit.nonprofitId };

export const nonprofitAtlasCitation = atlasCitation;
