/**
 * Public types of the grant fit score. `../grantScoring.ts` re-exports every
 * one of them, so importers keep reading them from there.
 */

export type NonprofitScoringProfile = {
  nonprofitId: string;
  name?: string | null;
  mission?: string | null;
  focusAreas?: string[] | null;
  state?: string | null;
  city?: string | null;
  countryCode?: string | null;
  /** From nonprofit_grant_profiles. */
  preferredFocusAreas?: string[] | null;
  preferredLocations?: string[] | null;
  minGrantAmount?: number | null;
  maxGrantAmount?: number | null;
  annualBudget?: number | null;
  staffCount?: number | null;
  yearFounded?: number | null;
  isStartup?: boolean | null;
  /** Optional pre-computed embedding for mission. If absent, falls back to keyword overlap. */
  missionEmbedding?: number[] | null;
};

export type GrantScoringInput = {
  id: string;
  title?: string | null;
  funderName?: string | null;
  description?: string | null;
  summary?: string | null;
  aiGrantSummary?: string | null;
  amountMin?: number | null;
  amountMax?: number | null;
  deadline?: string | null;
  focusAreas?: string[] | null;
  geographicFocus?: string[] | null;
  state?: string | null;
  countryCode?: string | null;
  eligibilityCriteria?: string | null;
  startupFriendly?: boolean | null;
  costSharing?: boolean | null;
  dataQualityScore?: number | null;
  embedding?: number[] | null;
  /** When "state", Phase 3 scoring applies a pragmatic quality floor (pre-enrichment). */
  grantType?: string | null;
};

export type GrantScoreReason = {
  signal:
    | 'mission_fit'
    | 'focus_area_overlap'
    | 'geographic_fit'
    | 'amount_fit'
    | 'deadline_fit'
    | 'capacity_fit'
    | 'data_quality'
    | 'eligibility';
  /** 0..1 strength of the signal contribution. */
  strength: number;
  /** Short user-facing explanation. */
  detail: string;
};

export type GrantScoreWarning = {
  kind: 'geography' | 'amount' | 'deadline' | 'cost_share' | 'eligibility' | 'data_gap';
  message: string;
};

export type GrantScoreResult = {
  grantId: string;
  total: number;
  band: 'strong' | 'moderate' | 'explore' | 'blocked';
  subscores: {
    missionFit: number;
    focusAreaOverlap: number;
    geographicFit: number;
    amountFit: number;
    deadlineFit: number;
    capacityFit: number;
    dataQuality: number;
  };
  reasons: GrantScoreReason[];
  warnings: GrantScoreWarning[];
  /** True when at least one dealbreaker fired; UI should warn/block. */
  hasDealbreaker: boolean;
};
