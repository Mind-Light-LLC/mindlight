import { api } from '@api/client';
import type { CrmApiError } from './crmUniversalTypes';

/**
 * Narrowed Supabase client for Universal Donor Records.
 *
 * Strictly allow-listed to donor constituent tables and views. Beneficiary
 * `people` records are excluded by type and never queried or mutated here.
 */
export type AllowedCrmTable =
  | 'crm_organizations'
  | 'crm_affiliations'
  | 'donation_credits'
  | 'crm_pledges'
  | 'crm_pledge_installments'
  | 'crm_merge_audit'
  | 'crm_constituent_rollups'
  | 'crm_contacts';

export const DEFAULT_CRM_QUERY_LIMIT = 500;

export const CRM_ORG_COLUMNS =
  'id, nonprofit_id, name, organization_kind, ein, website, email, phone, address_line1, address_line2, address_city, address_state, address_zip, address_country, parent_organization_id, linked_principal_id, connector_id, last_sync_run_id, external_id, tags, notes_summary, metadata, created_by, created_at, updated_at, deleted_at';

export const CRM_AFFILIATION_COLUMNS =
  'id, nonprofit_id, crm_contact_id, crm_organization_id, role_title, affiliation_kind, is_primary, status, start_date, end_date, notes, created_by, created_at, updated_at, deleted_at';

export const DONATION_CREDIT_COLUMNS =
  'id, nonprofit_id, donation_id, credit_type, credit_reason, crm_contact_id, crm_organization_id, match_parent_donation_id, amount, currency, notes, created_by, created_at, updated_at, deleted_at';

export const CRM_PLEDGE_COLUMNS =
  'id, nonprofit_id, crm_contact_id, crm_organization_id, legacy_pledge_id, pledge_title, total_amount, currency, pledged_date, expected_fulfillment_date, status, fund_name, campaign_name, appeal_name, restriction_type, is_conditional, condition_notes, created_by, created_at, updated_at, deleted_at';

export const CRM_INSTALLMENT_COLUMNS =
  'id, nonprofit_id, crm_pledge_id, sequence_number, due_date, scheduled_amount, paid_amount, status, paid_at, matched_donation_id, notes, created_at, updated_at, deleted_at';

export const CRM_MERGE_AUDIT_COLUMNS =
  'id, nonprofit_id, entity_kind, survivor_contact_id, merged_contact_id, survivor_organization_id, merged_organization_id, merge_reason, field_resolutions, reassigned_counts, merged_snapshot, merged_by, merged_at, created_at, updated_at, deleted_at';

export const CRM_ROLLUP_COLUMNS =
  'nonprofit_id, crm_contact_id, first_name, last_name, email, entity_type, direct_gift_count, direct_hard_total, ledger_hard_credit_total, soft_credit_total, soft_credit_count, combined_influence_total, largest_gift_amount, first_gift_date, last_gift_date, active_pledge_total, pledge_paid_total, open_pledge_balance, active_affiliation_count, primary_organization_id';

export const CRM_ROLLUP_QUERY_FIELDS = {
  nonprofitId: 'nonprofit_id',
  contactId: 'crm_contact_id',
  influenceTotal: 'combined_influence_total',
} as const;

export interface CrmQueryChain extends PromiseLike<{ data: unknown; error: CrmApiError | null }> {
  select(columns: string): CrmQueryChain;
  eq(column: string, value: string | boolean): CrmQueryChain;
  in(column: string, values: string[]): CrmQueryChain;
  is(column: string, value: null): CrmQueryChain;
  order(column: string, options: { ascending: boolean }): CrmQueryChain;
  limit(count: number): CrmQueryChain;
  single(): PromiseLike<{ data: unknown; error: CrmApiError | null }>;
}

interface CrmTableRef {
  select(columns: string): CrmQueryChain;
  insert(values: Record<string, unknown> | Record<string, unknown>[]): CrmQueryChain;
  update(values: Record<string, unknown>): CrmQueryChain;
}

interface NarrowCrmClient {
  from(table: AllowedCrmTable): CrmTableRef;
}

export function crmDb(): NarrowCrmClient {
  return api.supabase as unknown as NarrowCrmClient;
}

export function asArray<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

export function asRow<T>(data: unknown): T | null {
  return data && typeof data === 'object' ? (data as T) : null;
}

export function toCents(amount: number): number {
  return Math.round((Number(amount) || 0) * 100);
}

export function asCrmError(error: unknown): CrmApiError {
  if (error && typeof error === 'object' && 'message' in error) {
    return { message: String((error as { message: unknown }).message) };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}
