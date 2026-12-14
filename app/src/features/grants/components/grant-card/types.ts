export type GrantFitBand = 'strong' | 'moderate' | 'explore' | 'blocked';

export type GrantFitReason = {
  signal:
    | 'mission_fit'
    | 'focus_area_overlap'
    | 'geographic_fit'
    | 'amount_fit'
    | 'deadline_fit'
    | 'capacity_fit'
    | 'data_quality'
    | 'eligibility';
  strength: number;
  detail: string;
};

export type GrantFitWarning = {
  kind: 'geography' | 'amount' | 'deadline' | 'cost_share' | 'eligibility' | 'data_gap';
  message: string;
};

export interface GrantCardGrant {
  match_score?: number;
  fit_band?: GrantFitBand | null;
  fit_dealbreaker?: boolean;
  fit_reasons?: GrantFitReason[];
  fit_warnings?: GrantFitWarning[];
  grant_type?: string;
  state?: string;
  deadline?: string | null;
  funder_name?: string;
  title?: string;
  summary?: string;
  description?: string;
  geographic_focus?: string[];
  is_forecast?: boolean;
  is_new?: boolean;
  amount_max?: number;
  resonance?: { resonanceLevel?: string } | null;
  solicitation_parsed?: { is_forecast?: boolean } | null;
  raw_data?: { is_forecast?: boolean } | null;
  [key: string]: unknown;
}

export interface GrantCardProps {
  grant: GrantCardGrant;
  onClick: () => void;
  nonprofit?: Record<string, unknown> | null;
  onFeedback?: (
    grant: GrantCardGrant,
    interactionType: string,
    outcomeValue: number,
    implicitMeta?: Record<string, unknown>,
  ) => void;
}
