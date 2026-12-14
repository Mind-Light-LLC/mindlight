/**
 * Type definitions for Universal Donor Records:
 *   - crm_organizations
 *   - crm_affiliations
 *   - donation_credits (hard/soft + match_parent_donation_id)
 *   - crm_pledges & crm_pledge_installments
 *   - crm_merge_audit
 *   - crm_constituent_rollups (SECURITY INVOKER view)
 *
 * Strictly scoped to donor constituent tables. Beneficiary `people` records are
 * never referenced or merged by this domain.
 */

export type CrmOrganizationKind =
  | 'foundation'
  | 'corporation'
  | 'daf_sponsor'
  | 'government'
  | 'nonprofit'
  | 'faith_group'
  | 'civic_group'
  | 'other';

export interface CrmOrganizationRow {
  id: string;
  nonprofit_id: string;
  name: string;
  organization_kind: CrmOrganizationKind;
  ein: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  address_country: string | null;
  parent_organization_id: string | null;
  linked_principal_id: string | null;
  connector_id: string | null;
  last_sync_run_id: string | null;
  external_id: string | null;
  tags: string[];
  notes_summary: string | null;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CreateCrmOrganizationInput {
  nonprofitId: string;
  name: string;
  organizationKind?: CrmOrganizationKind;
  ein?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
  parentOrganizationId?: string | null;
  notesSummary?: string | null;
  tags?: string[];
}

export interface UpdateCrmOrganizationPatch {
  name?: string;
  organizationKind?: CrmOrganizationKind;
  ein?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
  notesSummary?: string | null;
  tags?: string[];
}

export type CrmAffiliationKind =
  | 'employee'
  | 'board_member'
  | 'program_officer'
  | 'daf_advisor'
  | 'executive'
  | 'volunteer'
  | 'trustee'
  | 'other';

export type CrmAffiliationStatus = 'active' | 'former';

export interface CrmAffiliationRow {
  id: string;
  nonprofit_id: string;
  crm_contact_id: string;
  crm_organization_id: string;
  role_title: string | null;
  affiliation_kind: CrmAffiliationKind;
  is_primary: boolean;
  status: CrmAffiliationStatus;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CreateCrmAffiliationInput {
  nonprofitId: string;
  crmContactId: string;
  crmOrganizationId: string;
  affiliationKind: CrmAffiliationKind;
  roleTitle?: string | null;
  isPrimary?: boolean;
  status?: CrmAffiliationStatus;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
}

export type DonationCreditType = 'hard' | 'soft';

export type DonationCreditReason =
  | 'direct'
  | 'daf_advisor'
  | 'employer_match'
  | 'household'
  | 'solicitor'
  | 'tribute'
  | 'board_influence'
  | 'other';

export interface DonationCreditRow {
  id: string;
  nonprofit_id: string;
  donation_id: string;
  credit_type: DonationCreditType;
  credit_reason: DonationCreditReason;
  crm_contact_id: string | null;
  crm_organization_id: string | null;
  match_parent_donation_id: string | null;
  amount: number;
  currency: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CreateDonationCreditInput {
  nonprofitId: string;
  donationId: string;
  creditType: DonationCreditType;
  creditReason?: DonationCreditReason;
  crmContactId?: string | null;
  crmOrganizationId?: string | null;
  matchParentDonationId?: string | null;
  amount: number;
  currency?: string;
  notes?: string | null;
}

export type CrmPledgeStatus =
  'draft' | 'active' | 'partially_fulfilled' | 'fulfilled' | 'written_off' | 'cancelled';

export type CrmPledgeRestrictionType =
  'unrestricted' | 'temporarily_restricted' | 'permanently_restricted';

export type CrmPledgeInstallmentStatus =
  'scheduled' | 'due' | 'partially_paid' | 'paid' | 'overdue' | 'written_off' | 'cancelled';

export interface CrmPledgeRow {
  id: string;
  nonprofit_id: string;
  crm_contact_id: string | null;
  crm_organization_id: string | null;
  legacy_pledge_id: string | null;
  pledge_title: string | null;
  total_amount: number;
  currency: string;
  pledged_date: string;
  expected_fulfillment_date: string | null;
  status: CrmPledgeStatus;
  fund_name: string | null;
  campaign_name: string | null;
  appeal_name: string | null;
  restriction_type: CrmPledgeRestrictionType;
  is_conditional: boolean;
  condition_notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CrmPledgeInstallmentRow {
  id: string;
  nonprofit_id: string;
  crm_pledge_id: string;
  sequence_number: number;
  due_date: string;
  scheduled_amount: number;
  paid_amount: number;
  status: CrmPledgeInstallmentStatus;
  paid_at: string | null;
  matched_donation_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CrmPledgeWithInstallments extends CrmPledgeRow {
  installments: CrmPledgeInstallmentRow[];
}

export interface CrmPledgeInstallmentDraft {
  sequenceNumber: number;
  dueDate: string;
  scheduledAmount: number;
}

export interface CreateCrmPledgeInput {
  nonprofitId: string;
  crmContactId?: string | null;
  crmOrganizationId?: string | null;
  pledgeTitle?: string | null;
  totalAmount: number;
  currency?: string;
  pledgedDate: string;
  expectedFulfillmentDate?: string | null;
  fundName?: string | null;
  campaignName?: string | null;
  appealName?: string | null;
  restrictionType?: CrmPledgeRestrictionType;
  isConditional?: boolean;
  conditionNotes?: string | null;
  installments: CrmPledgeInstallmentDraft[];
}

export interface RecordCrmInstallmentPaymentInput {
  pledgeId: string;
  installmentId: string;
  paidAmount: number;
  paidAt: string;
  matchedDonationId?: string | null;
}

export type CrmMergeEntityKind = 'contact' | 'organization';

export interface CrmMergeAuditRow {
  id: string;
  nonprofit_id: string;
  entity_kind: CrmMergeEntityKind;
  survivor_contact_id: string | null;
  merged_contact_id: string | null;
  survivor_organization_id: string | null;
  merged_organization_id: string | null;
  merge_reason: string;
  field_resolutions: Record<string, unknown>;
  reassigned_counts: Record<string, number>;
  merged_snapshot: Record<string, unknown>;
  merged_by: string;
  merged_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ApproveDuplicateMergeInput {
  nonprofitId: string;
  entityKind: CrmMergeEntityKind;
  survivorId: string;
  mergedId: string;
  mergeReason: string;
  approvedByUserId: string;
  fieldResolutions: Record<string, unknown>;
  reassignedCounts?: Record<string, number>;
  mergedSnapshot: Record<string, unknown>;
}

export interface ReverseDuplicateMergeInput {
  nonprofitId: string;
  auditId: string;
  reversedByUserId: string;
  reversalReason?: string;
}

export interface CrmConstituentRollupRow {
  nonprofit_id: string;
  crm_contact_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  entity_type: string | null;
  direct_gift_count: number;
  direct_hard_total: number;
  ledger_hard_credit_total: number;
  soft_credit_total: number;
  soft_credit_count: number;
  combined_influence_total: number;
  largest_gift_amount: number | null;
  first_gift_date: string | null;
  last_gift_date: string | null;
  active_pledge_total: number;
  pledge_paid_total: number;
  open_pledge_balance: number;
  active_affiliation_count: number;
  primary_organization_id: string | null;
}

export interface CrmApiError {
  message: string;
}

export interface CrmApiListResult<T> {
  data: T[];
  error: CrmApiError | null;
}

export interface CrmApiResult<T> {
  data: T | null;
  error: CrmApiError | null;
}

export interface CrmApiWriteResult {
  error: CrmApiError | null;
}
