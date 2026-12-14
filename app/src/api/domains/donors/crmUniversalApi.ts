import {
  asArray,
  asCrmError,
  asRow,
  CRM_AFFILIATION_COLUMNS,
  CRM_ORG_COLUMNS,
  CRM_ROLLUP_COLUMNS,
  CRM_ROLLUP_QUERY_FIELDS,
  crmDb,
  DEFAULT_CRM_QUERY_LIMIT,
  DONATION_CREDIT_COLUMNS,
  toCents,
} from './crmUniversalClient';
import {
  approveDuplicateMerge,
  createCrmPledgeWithInstallments,
  listCrmMergeAudit,
  listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment,
  reverseDuplicateMerge,
} from './crmUniversalPledgesMerge';
import type {
  CreateCrmAffiliationInput,
  CreateCrmOrganizationInput,
  CreateDonationCreditInput,
  CrmAffiliationRow,
  CrmApiListResult,
  CrmApiResult,
  CrmConstituentRollupRow,
  CrmOrganizationRow,
  DonationCreditRow,
  UpdateCrmOrganizationPatch,
} from './crmUniversalTypes';

export type * from './crmUniversalTypes';
export {
  approveDuplicateMerge,
  createCrmPledgeWithInstallments,
  listCrmMergeAudit,
  listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment,
  reverseDuplicateMerge,
};

export async function listCrmOrganizations(
  nonprofitId?: string,
  limit = DEFAULT_CRM_QUERY_LIMIT,
): Promise<CrmApiListResult<CrmOrganizationRow>> {
  if (!nonprofitId) return { data: [], error: null };
  try {
    const res = await crmDb()
      .from('crm_organizations')
      .select(CRM_ORG_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(limit);
    if (res.error) return { data: [], error: res.error };
    return { data: asArray<CrmOrganizationRow>(res.data), error: null };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function createCrmOrganization(
  input: CreateCrmOrganizationInput,
): Promise<CrmApiResult<CrmOrganizationRow>> {
  if (!input.nonprofitId) return { data: null, error: { message: 'No organization selected' } };
  const trimmedName = input.name.trim();
  if (!trimmedName) return { data: null, error: { message: 'Account name is required' } };
  try {
    const res = await crmDb()
      .from('crm_organizations')
      .insert({
        nonprofit_id: input.nonprofitId,
        name: trimmedName,
        organization_kind: input.organizationKind ?? 'other',
        ein: input.ein?.trim() || null,
        website: input.website?.trim() || null,
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
        address_city: input.addressCity?.trim() || null,
        address_state: input.addressState?.trim() || null,
        parent_organization_id: input.parentOrganizationId ?? null,
        notes_summary: input.notesSummary?.trim() || null,
        tags: input.tags ?? [],
      })
      .select(CRM_ORG_COLUMNS)
      .single();
    if (res.error) return { data: null, error: res.error };
    return { data: asRow<CrmOrganizationRow>(res.data), error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function updateCrmOrganization(
  organizationId: string,
  patch: UpdateCrmOrganizationPatch,
): Promise<CrmApiResult<CrmOrganizationRow>> {
  if (!organizationId) return { data: null, error: { message: 'Missing organization id' } };
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.organizationKind !== undefined) payload.organization_kind = patch.organizationKind;
  if (patch.ein !== undefined) payload.ein = patch.ein?.trim() || null;
  if (patch.website !== undefined) payload.website = patch.website?.trim() || null;
  if (patch.email !== undefined) payload.email = patch.email?.trim() || null;
  if (patch.phone !== undefined) payload.phone = patch.phone?.trim() || null;
  if (patch.addressCity !== undefined) payload.address_city = patch.addressCity?.trim() || null;
  if (patch.addressState !== undefined) payload.address_state = patch.addressState?.trim() || null;
  if (patch.notesSummary !== undefined) payload.notes_summary = patch.notesSummary?.trim() || null;
  if (patch.tags !== undefined) payload.tags = patch.tags;

  try {
    const res = await crmDb()
      .from('crm_organizations')
      .update(payload)
      .eq('id', organizationId)
      .select(CRM_ORG_COLUMNS)
      .single();
    if (res.error) return { data: null, error: res.error };
    return { data: asRow<CrmOrganizationRow>(res.data), error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function listCrmAffiliations(
  nonprofitId?: string,
  options?: { organizationId?: string; contactId?: string; limit?: number },
): Promise<CrmApiListResult<CrmAffiliationRow>> {
  if (!nonprofitId) return { data: [], error: null };
  try {
    let query = crmDb()
      .from('crm_affiliations')
      .select(CRM_AFFILIATION_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('is_primary', { ascending: false })
      .limit(options?.limit ?? DEFAULT_CRM_QUERY_LIMIT);
    if (options?.organizationId) query = query.eq('crm_organization_id', options.organizationId);
    if (options?.contactId) query = query.eq('crm_contact_id', options.contactId);
    const res = await query;
    if (res.error) return { data: [], error: res.error };
    return { data: asArray<CrmAffiliationRow>(res.data), error: null };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function createCrmAffiliation(
  input: CreateCrmAffiliationInput,
): Promise<CrmApiResult<CrmAffiliationRow>> {
  if (!input.nonprofitId || !input.crmContactId || !input.crmOrganizationId) {
    return { data: null, error: { message: 'Contact and organization are required' } };
  }
  try {
    const res = await crmDb()
      .from('crm_affiliations')
      .insert({
        nonprofit_id: input.nonprofitId,
        crm_contact_id: input.crmContactId,
        crm_organization_id: input.crmOrganizationId,
        affiliation_kind: input.affiliationKind,
        role_title: input.roleTitle?.trim() || null,
        is_primary: Boolean(input.isPrimary),
        status: input.status ?? 'active',
        start_date: input.startDate ?? null,
        end_date: input.endDate ?? null,
        notes: input.notes?.trim() || null,
      })
      .select(CRM_AFFILIATION_COLUMNS)
      .single();
    if (res.error) return { data: null, error: res.error };
    return { data: asRow<CrmAffiliationRow>(res.data), error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function listDonationCredits(
  nonprofitId?: string,
  options?: { donationId?: string; contactId?: string; organizationId?: string; limit?: number },
): Promise<CrmApiListResult<DonationCreditRow>> {
  if (!nonprofitId) return { data: [], error: null };
  try {
    let query = crmDb()
      .from('donation_credits')
      .select(DONATION_CREDIT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(options?.limit ?? DEFAULT_CRM_QUERY_LIMIT);
    if (options?.donationId) query = query.eq('donation_id', options.donationId);
    if (options?.contactId) query = query.eq('crm_contact_id', options.contactId);
    if (options?.organizationId) query = query.eq('crm_organization_id', options.organizationId);
    const res = await query;
    if (res.error) return { data: [], error: res.error };
    return { data: asArray<DonationCreditRow>(res.data), error: null };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function createDonationCredit(
  input: CreateDonationCreditInput,
): Promise<CrmApiResult<DonationCreditRow>> {
  if (!input.nonprofitId || !input.donationId) {
    return { data: null, error: { message: 'Donation id and organization are required' } };
  }
  if (!input.crmContactId && !input.crmOrganizationId) {
    return { data: null, error: { message: 'Select a donor or institutional account for credit' } };
  }
  if (input.matchParentDonationId && input.matchParentDonationId === input.donationId) {
    return { data: null, error: { message: 'A gift cannot match itself' } };
  }
  if (toCents(input.amount) < 0) {
    return { data: null, error: { message: 'Credit amount cannot be negative' } };
  }
  try {
    const res = await crmDb()
      .from('donation_credits')
      .insert({
        nonprofit_id: input.nonprofitId,
        donation_id: input.donationId,
        credit_type: input.creditType,
        credit_reason: input.creditReason ?? 'direct',
        crm_contact_id: input.crmContactId ?? null,
        crm_organization_id: input.crmOrganizationId ?? null,
        match_parent_donation_id: input.matchParentDonationId ?? null,
        amount: toCents(input.amount) / 100,
        currency: (input.currency ?? 'USD').toUpperCase(),
        notes: input.notes?.trim() || null,
      })
      .select(DONATION_CREDIT_COLUMNS)
      .single();
    if (res.error) return { data: null, error: res.error };
    return { data: asRow<DonationCreditRow>(res.data), error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function listCrmConstituentRollups(
  nonprofitId?: string,
  limit = DEFAULT_CRM_QUERY_LIMIT,
): Promise<CrmApiListResult<CrmConstituentRollupRow>> {
  if (!nonprofitId) return { data: [], error: null };
  try {
    const res = await crmDb()
      .from('crm_constituent_rollups')
      .select(CRM_ROLLUP_COLUMNS)
      .eq(CRM_ROLLUP_QUERY_FIELDS.nonprofitId, nonprofitId)
      .order(CRM_ROLLUP_QUERY_FIELDS.influenceTotal, { ascending: false })
      .limit(limit);
    if (res.error) return { data: [], error: res.error };
    return { data: asArray<CrmConstituentRollupRow>(res.data), error: null };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function getCrmConstituentRollup(
  nonprofitId: string,
  crmContactId: string,
): Promise<CrmApiResult<CrmConstituentRollupRow>> {
  if (!nonprofitId || !crmContactId) return { data: null, error: null };
  try {
    const res = await crmDb()
      .from('crm_constituent_rollups')
      .select(CRM_ROLLUP_COLUMNS)
      .eq(CRM_ROLLUP_QUERY_FIELDS.nonprofitId, nonprofitId)
      .eq(CRM_ROLLUP_QUERY_FIELDS.contactId, crmContactId)
      .single();
    if (res.error) return { data: null, error: res.error };
    return { data: asRow<CrmConstituentRollupRow>(res.data), error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export const crmUniversalApi = {
  listCrmOrganizations,
  createCrmOrganization,
  updateCrmOrganization,
  listCrmAffiliations,
  createCrmAffiliation,
  listDonationCredits,
  createDonationCredit,
  listCrmPledgesWithInstallments,
  createCrmPledgeWithInstallments,
  recordCrmInstallmentPayment,
  listCrmMergeAudit,
  approveDuplicateMerge,
  reverseDuplicateMerge,
  listCrmConstituentRollups,
  getCrmConstituentRollup,
};
