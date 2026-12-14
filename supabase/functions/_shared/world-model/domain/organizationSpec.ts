/**
 * Canonical "showcase-ready nonprofit" specification — Phil's world model of
 * exactly what data Mind Light needs for every nonprofit.
 *
 * SINGLE SOURCE OF TRUTH. Edit this file, then regenerate the JSON mirror that
 * the Python scraper (scripts/tools/data_foundry.py) and discovery ranking
 * (src/utils/ranking.ts) consume:
 *
 *   deno run --allow-write scripts/tools/generate-nonprofit-spec.ts
 *
 * Fields are keyed by `nonprofits` table column (snake_case) — the shared
 * vocabulary across the Deno, Python, and frontend stacks.
 */

/** Ordered importance tiers a nonprofit's data falls into. */
export type NonprofitSpecTier =
  'identity' | 'showcase_core' | 'impact' | 'transparency' | 'enrichment';

/** One field in the canonical nonprofit record. */
export type NonprofitSpecField = {
  /** snake_case column on the `nonprofits` table. */
  column: string;
  tier: NonprofitSpecTier;
  /** A record is not listable until every required field is present. */
  required: boolean;
  /** Points (0-100 total across all fields) added to completeness when present. */
  weight: number;
  label: string;
};

/** Who Mind Light can fully support today. */
export type NonprofitEligibility = {
  /** US IRS subsection a domestic nonprofit must hold. */
  usTaxStatus: string;
  /** Clarifies federal/state tax exemption (P13210) vs state corporate legal form (P1454). */
  usLegalFormNote?: string;
  /** ISO country codes with full Phil workspace support. Others onboard read-only. */
  supportedCountries: string[];
  note: string;
};

export type NonprofitSpec = {
  version: number;
  eligibility: NonprofitEligibility;
  fields: NonprofitSpecField[];
};

/**
 * The canonical spec. Field weights sum to 100.
 */
export const NONPROFIT_SPEC: NonprofitSpec = {
  version: 1,
  eligibility: {
    usTaxStatus: '501c3',
    usLegalFormNote:
      'usTaxStatus (Wikidata P13210, e.g. IRS 501(c)(3) or CA FTB 23701d) records tax-exempt status, distinct from state corporate legalForm (Wikidata P1454, e.g. California Nonprofit Public Benefit Corporation).',
    supportedCountries: ['US'],
    note: "Non-US nonprofits onboard read-only — 'Phil workspace coming soon'.",
  },
  fields: [
    // identity (35) — without these a record is not a valid nonprofit
    { column: 'name', tier: 'identity', required: true, weight: 10, label: 'Organization name' },
    { column: 'ein', tier: 'identity', required: true, weight: 15, label: 'EIN' },
    { column: 'category', tier: 'identity', required: true, weight: 10, label: 'Category' },
    // showcase_core (30) — needed to render a credible public profile
    {
      column: 'description',
      tier: 'showcase_core',
      required: true,
      weight: 10,
      label: 'Description',
    },
    { column: 'website_url', tier: 'showcase_core', required: true, weight: 7, label: 'Website' },
    { column: 'logo_url', tier: 'showcase_core', required: false, weight: 8, label: 'Logo' },
    { column: 'location', tier: 'showcase_core', required: false, weight: 5, label: 'Location' },
    // impact (20) — the narrative and visuals that make a profile compelling
    { column: 'issue', tier: 'impact', required: false, weight: 5, label: 'Issue addressed' },
    { column: 'solution', tier: 'impact', required: false, weight: 5, label: 'Solution' },
    { column: 'video_url', tier: 'impact', required: false, weight: 5, label: 'Impact video' },
    {
      column: 'gallery_images',
      tier: 'impact',
      required: false,
      weight: 3,
      label: 'Gallery images',
    },
    { column: 'hero_image_url', tier: 'impact', required: false, weight: 2, label: 'Hero image' },
    // transparency (8) — financial trust signals
    {
      column: 'revenue',
      tier: 'transparency',
      required: false,
      weight: 3,
      label: 'Annual revenue',
    },
    {
      column: 'expenses',
      tier: 'transparency',
      required: false,
      weight: 3,
      label: 'Annual expenses',
    },
    {
      column: 'founded_year',
      tier: 'transparency',
      required: false,
      weight: 2,
      label: 'Year founded',
    },
    // enrichment (7) — AI/derived fields that round out discovery
    {
      column: 'ai_impact_summary',
      tier: 'enrichment',
      required: false,
      weight: 3,
      label: 'AI impact summary',
    },
    {
      column: 'discovery_tags',
      tier: 'enrichment',
      required: false,
      weight: 2,
      label: 'Discovery tags',
    },
    {
      column: 'executive_director_name',
      tier: 'enrichment',
      required: false,
      weight: 2,
      label: 'Executive director',
    },
  ],
};

/** Columns that must be present for a nonprofit record to be listable. */
export const REQUIRED_FIELDS: readonly string[] = NONPROFIT_SPEC.fields
  .filter((f) => f.required)
  .map((f) => f.column);

/** Completeness band derived from the 0-100 score. */
export type CompletenessTier = 'incomplete' | 'developing' | 'showcase_ready' | 'exemplary';

export type CompletenessResult = {
  /** 0-100 weighted completeness across the canonical spec. */
  score: number;
  tier: CompletenessTier;
  /** Required columns that are absent — record is not listable until empty. */
  missingRequired: string[];
  /** All spec columns (required or not) that are absent. */
  missingFields: string[];
};

/** A nonprofit record keyed by `nonprofits` table columns. */
export type NonprofitRecordLike = Record<string, unknown>;

/** True when a record value counts as populated. */
function isPresent(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  return true;
}

function tierForScore(score: number): CompletenessTier {
  if (score >= 90) return 'exemplary';
  if (score >= 70) return 'showcase_ready';
  if (score >= 40) return 'developing';
  return 'incomplete';
}

/**
 * Score a nonprofit record against the canonical spec.
 * `record` is keyed by `nonprofits` table columns (snake_case).
 */
export function assessNonprofitCompleteness(record: NonprofitRecordLike): CompletenessResult {
  let score = 0;
  const missingRequired: string[] = [];
  const missingFields: string[] = [];

  for (const field of NONPROFIT_SPEC.fields) {
    if (isPresent(record[field.column])) {
      score += field.weight;
    } else {
      missingFields.push(field.column);
      if (field.required) missingRequired.push(field.column);
    }
  }

  return { score, tier: tierForScore(score), missingRequired, missingFields };
}
