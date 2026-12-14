/**
 * Foundation Live Bilateral GMS row types and enums (Wave 3 Cell B3.3).
 * Mirrors `20261207120300_foundation_gms_bilateral_tables.sql`.
 * Zero `any`, zero em dashes.
 */

export type FoundationRfpSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'clarification_requested'
  | 'recommended'
  | 'approved'
  | 'declined'
  | 'withdrawn';

export type FoundationReviewStage =
  'initial_screen' | 'program_review' | 'due_diligence' | 'committee' | 'board_docket';

export type FoundationReviewRecommendation =
  'pending' | 'advance' | 'clarify' | 'recommend_award' | 'decline' | 'recused';

export type FoundationAdvisedFundType =
  | 'donor_advised'
  | 'field_of_interest'
  | 'designated'
  | 'unrestricted'
  | 'scholarship'
  | 'agency_endowment';

export type FoundationAdvisedFundStatus = 'draft' | 'active' | 'paused' | 'closed';

export type FoundationGrantRestrictionType =
  | 'general_operating'
  | 'program_restricted'
  | 'capital'
  | 'capacity_building'
  | 'endowment'
  | 'fiscal_sponsorship';

export type FoundationGrantAwardStatus =
  'staged' | 'offered' | 'active' | 'reporting' | 'completed' | 'amended' | 'cancelled';

export type FoundationTranchePaymentMethod = 'ach' | 'wire' | 'check' | 'daf_transfer' | 'other';

export type FoundationGrantTrancheStatus =
  | 'scheduled'
  | 'pending_conditions'
  | 'ready_for_release'
  | 'disbursed'
  | 'reconciled'
  | 'held'
  | 'cancelled';

export type FoundationSiteVisitMode = 'in_person' | 'virtual' | 'hybrid';

export type FoundationSiteVisitStatus =
  'proposed' | 'confirmed' | 'completed' | 'rescheduled' | 'cancelled';

export type ClarificationTopicKind =
  | 'general'
  | 'budget'
  | 'compliance'
  | 'program_metrics'
  | 'reporting'
  | 'site_visit'
  | 'disbursement';

export type ClarificationThreadStatus =
  'open' | 'awaiting_nonprofit' | 'awaiting_counterparty' | 'resolved' | 'closed';

export interface ClarificationMessage {
  id: string;
  sender_user_id: string;
  sender_side: 'foundation' | 'nonprofit';
  body: string;
  citation_token?: string | null;
  sent_at: string;
}

export interface FoundationRfpSubmission {
  id: string;
  rfp_id: string | null;
  foundation_principal_id: string;
  nonprofit_id: string;
  tenant_id: string;
  submission_title: string;
  program_area: string | null;
  requested_amount_cents: number;
  status: FoundationRfpSubmissionStatus;
  submitted_by: string | null;
  submitted_at: string | null;
  decision_at: string | null;
  decision_notes: string | null;
  narrative_payload: Record<string, unknown>;
  budget_payload: Record<string, unknown>;
  data_room_snapshot_id: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoundationApplicationReview {
  id: string;
  submission_id: string;
  foundation_principal_id: string;
  nonprofit_id: string;
  tenant_id: string;
  reviewer_user_id: string;
  review_stage: FoundationReviewStage;
  recommendation: FoundationReviewRecommendation;
  overall_score: number | null;
  rubric_scores: Record<string, unknown>;
  conflict_of_interest_disclosed: boolean;
  internal_notes: string | null;
  completed_at: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoundationAdvisedFund {
  id: string;
  foundation_principal_id: string;
  advisor_principal_id: string | null;
  designated_nonprofit_id: string | null;
  tenant_id: string;
  fund_name: string;
  fund_code: string | null;
  fund_type: FoundationAdvisedFundType;
  balance_cents: number;
  available_to_grant_cents: number;
  spending_policy_rate: number | null;
  status: FoundationAdvisedFundStatus;
  primary_advisor_user_id: string | null;
  metadata: Record<string, unknown>;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoundationGrantAward {
  id: string;
  foundation_principal_id: string;
  nonprofit_id: string;
  rfp_id: string | null;
  submission_id: string | null;
  advised_fund_id: string | null;
  tenant_id: string;
  award_number: string | null;
  award_title: string;
  award_amount_cents: number;
  disbursed_cents: number;
  restriction_type: FoundationGrantRestrictionType;
  grant_start_date: string | null;
  grant_end_date: string | null;
  status: FoundationGrantAwardStatus;
  agreement_signed_at: string | null;
  approved_by: string | null;
  accepted_by: string | null;
  reporting_requirements: unknown[];
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoundationGrantTranche {
  id: string;
  award_id: string;
  foundation_principal_id: string;
  nonprofit_id: string;
  tenant_id: string;
  tranche_number: number;
  amount_cents: number;
  scheduled_date: string;
  disbursed_at: string | null;
  payment_method: FoundationTranchePaymentMethod;
  payment_reference: string | null;
  status: FoundationGrantTrancheStatus;
  release_conditions: unknown[];
  conditions_met_at: string | null;
  approved_by: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoundationSiteVisit {
  id: string;
  foundation_principal_id: string;
  nonprofit_id: string;
  submission_id: string | null;
  award_id: string | null;
  tenant_id: string;
  visit_title: string;
  visit_mode: FoundationSiteVisitMode;
  scheduled_start_at: string;
  scheduled_end_at: string | null;
  location_label: string | null;
  status: FoundationSiteVisitStatus;
  agenda: string | null;
  shared_summary: string | null;
  lead_visitor_user_id: string | null;
  host_contact_user_id: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface BilateralClarificationThread {
  id: string;
  counterparty_principal_id: string;
  nonprofit_id: string;
  submission_id: string | null;
  award_id: string | null;
  site_visit_id: string | null;
  tenant_id: string;
  subject: string;
  topic_kind: ClarificationTopicKind;
  status: ClarificationThreadStatus;
  messages: ClarificationMessage[];
  opened_by: string;
  resolved_by: string | null;
  resolved_at: string | null;
  last_message_at: string;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export * from './foundationGmsInputTypes';
