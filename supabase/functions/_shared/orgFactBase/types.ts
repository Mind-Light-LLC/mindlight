export const ORG_FACT_DOMAINS = [
  'mission',
  'programs',
  'outcomes',
  'budget',
  'staff',
  'past_grants',
  'board',
] as const;

export type OrgFactDomain = (typeof ORG_FACT_DOMAINS)[number];
export type OrgFactSourceKind =
  'onboarding_record' | 'past_proposal' | 'form_990' | 'annual_report' | 'field_fact';
export type UploadedDocKind = 'past_proposal' | 'form_990' | 'annual_report';

export interface FactCandidateInput {
  id?: string;
  domain: OrgFactDomain;
  statement: string;
  sourceKind?: OrgFactSourceKind;
  sourceId?: string;
  sourceTitle?: string;
  section?: string | null;
  page?: number | null;
  evidenceQuote?: string | null;
  isNonGaap990?: boolean;
  taxYear?: number | null;
  confidence?: number;
}

export interface CitedOrgFact extends FactCandidateInput {
  id: string;
  sourceKind: OrgFactSourceKind;
  sourceId: string;
  sourceTitle: string;
  providedOrInferred: 'provided' | 'inferred';
  verificationLevel: 'confirmed' | 'unverified';
  reviewStatus: 'confirmed' | 'needs_confirmation' | 'rejected';
  fieldKey?: string;
}

export interface OrgFactBaseReadiness {
  isMinimumComplete: boolean;
  presentDomains: OrgFactDomain[];
  missingDomains: OrgFactDomain[];
  unconfirmedDomains: OrgFactDomain[];
  promptsForMissingDomains: Partial<Record<OrgFactDomain, string>>;
}

export interface ExtractDocInput {
  kind: UploadedDocKind;
  sourceId: string;
  title: string;
  content: string;
  xmlContent?: string | null;
  taxYear?: number | null;
}

export interface OrgFactBaseSnapshot {
  nonprofitId: string;
  nonprofitName: string;
  compiledAt: string;
  factsByDomain: Record<OrgFactDomain, CitedOrgFact[]>;
  confirmedFacts: CitedOrgFact[];
  unconfirmedFacts: CitedOrgFact[];
  readiness: OrgFactBaseReadiness;
  domainCounts: Record<OrgFactDomain, { confirmed: number; unconfirmed: number; total: number }>;
}

export interface StagedFieldFactRow {
  nonprofit_id: string;
  field_key: string;
  value: string;
  value_structured: Record<string, unknown>;
  provenance: Record<string, unknown>;
  verification_level: 'L0';
  provided_or_inferred: 'inferred';
  confidence: number;
  source_system: string;
  source_record_id: string;
}

export interface CompileOrgFactBaseInput {
  nonprofit: {
    id: string;
    name?: string | null;
    mission_statement?: string | null;
    fiscal_year?: number | null;
    annual_revenue?: number | null;
    annual_expenses?: number | null;
    tax_form_990_url?: string | null;
    compliance_990_url?: string | null;
    executive_director_name?: string | null;
    team_size?: number | null;
    ein?: string | null;
  };
  mission?: {
    mission_statement?: string | null;
    vision_statement?: string | null;
    theory_of_change?: string | null;
  } | null;
  programs?: ReadonlyArray<{
    id?: string;
    name: string;
    description?: string | null;
    public_blurb?: string | null;
    beneficiaries_served?: number | null;
  }>;
  outcomes?: ReadonlyArray<{
    id?: string;
    metric_name: string;
    metric_target?: number | null;
    metric_achieved?: number | null;
    metric_unit?: string | null;
  }>;
  grantProfile?: { annual_budget?: number | null; staff_count?: number | null } | null;
  team?: ReadonlyArray<{
    id?: string;
    full_name?: string | null;
    job_title?: string | null;
    role?: string | null;
    operator_role?: string | null;
    status?: string | null;
  }>;
  awardedGrants?: ReadonlyArray<{
    id?: string;
    status?: string | null;
    amount_awarded?: number | null;
    decision_date?: string | null;
    notes?: string | null;
    creation_context?: Record<string, unknown> | null;
  }>;
  fieldFacts?: ReadonlyArray<{
    id?: string;
    field_key: string;
    value?: string | null;
    value_structured?: Record<string, unknown> | null;
    provenance?: Record<string, unknown> | null;
    provided_or_inferred?: string | null;
    confidence?: number | null;
    valid_to?: string | null;
    deleted_at?: string | null;
    superseded_by?: string | null;
  }>;
  extractedFacts?: ReadonlyArray<CitedOrgFact>;
  asOfIso?: string;
}
