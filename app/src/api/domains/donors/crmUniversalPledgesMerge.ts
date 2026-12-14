import {
  asArray,
  asCrmError,
  asRow,
  CRM_INSTALLMENT_COLUMNS,
  CRM_MERGE_AUDIT_COLUMNS,
  CRM_PLEDGE_COLUMNS,
  crmDb,
  DEFAULT_CRM_QUERY_LIMIT,
  toCents,
  type AllowedCrmTable,
} from './crmUniversalClient';
import type {
  ApproveDuplicateMergeInput,
  CreateCrmPledgeInput,
  CrmApiListResult,
  CrmApiResult,
  CrmApiWriteResult,
  CrmMergeAuditRow,
  CrmPledgeInstallmentRow,
  CrmPledgeRow,
  CrmPledgeWithInstallments,
  RecordCrmInstallmentPaymentInput,
  ReverseDuplicateMergeInput,
} from './crmUniversalTypes';

export async function listCrmPledgesWithInstallments(
  nonprofitId?: string,
  options?: { contactId?: string; organizationId?: string; limit?: number },
): Promise<CrmApiListResult<CrmPledgeWithInstallments>> {
  if (!nonprofitId) return { data: [], error: null };
  const rowLimit = options?.limit ?? DEFAULT_CRM_QUERY_LIMIT;
  try {
    let query = crmDb()
      .from('crm_pledges')
      .select(CRM_PLEDGE_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('pledged_date', { ascending: false })
      .limit(rowLimit);
    if (options?.contactId) query = query.eq('crm_contact_id', options.contactId);
    if (options?.organizationId) query = query.eq('crm_organization_id', options.organizationId);
    const pledgeRes = await query;
    if (pledgeRes.error) return { data: [], error: pledgeRes.error };

    const pledges = asArray<CrmPledgeRow>(pledgeRes.data);
    if (pledges.length === 0) return { data: [], error: null };

    const instRes = await crmDb()
      .from('crm_pledge_installments')
      .select(CRM_INSTALLMENT_COLUMNS)
      .in(
        'crm_pledge_id',
        pledges.map((p) => p.id),
      )
      .is('deleted_at', null)
      .order('sequence_number', { ascending: true })
      .limit(rowLimit * 4);
    if (instRes.error) return { data: [], error: instRes.error };

    const byPledge = new Map<string, CrmPledgeInstallmentRow[]>();
    for (const row of asArray<CrmPledgeInstallmentRow>(instRes.data)) {
      const list = byPledge.get(row.crm_pledge_id) ?? [];
      list.push(row);
      byPledge.set(row.crm_pledge_id, list);
    }
    return {
      data: pledges.map((p) => ({ ...p, installments: byPledge.get(p.id) ?? [] })),
      error: null,
    };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function createCrmPledgeWithInstallments(
  input: CreateCrmPledgeInput,
): Promise<CrmApiResult<CrmPledgeWithInstallments>> {
  if (!input.nonprofitId) return { data: null, error: { message: 'No organization selected' } };
  if (!input.crmContactId && !input.crmOrganizationId) {
    return { data: null, error: { message: 'Select a donor or institutional account' } };
  }
  if (toCents(input.totalAmount) <= 0) {
    return { data: null, error: { message: 'Pledge amount must be greater than zero' } };
  }
  if (input.installments.length === 0) {
    return { data: null, error: { message: 'At least one installment is required' } };
  }
  const scheduledCents = input.installments.reduce((sum, l) => sum + toCents(l.scheduledAmount), 0);
  if (scheduledCents !== toCents(input.totalAmount)) {
    return { data: null, error: { message: 'Installments must add up to the pledge total' } };
  }

  const ordered = [...input.installments].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  try {
    const pledgeRes = await crmDb()
      .from('crm_pledges')
      .insert({
        nonprofit_id: input.nonprofitId,
        crm_contact_id: input.crmContactId ?? null,
        crm_organization_id: input.crmOrganizationId ?? null,
        pledge_title: input.pledgeTitle?.trim() || null,
        total_amount: toCents(input.totalAmount) / 100,
        currency: (input.currency ?? 'USD').toUpperCase(),
        pledged_date: input.pledgedDate,
        expected_fulfillment_date:
          input.expectedFulfillmentDate ?? ordered[ordered.length - 1]?.dueDate ?? null,
        status: 'active',
        fund_name: input.fundName?.trim() || null,
        campaign_name: input.campaignName?.trim() || null,
        appeal_name: input.appealName?.trim() || null,
        restriction_type: input.restrictionType ?? 'unrestricted',
        is_conditional: Boolean(input.isConditional),
        condition_notes: input.conditionNotes?.trim() || null,
      })
      .select(CRM_PLEDGE_COLUMNS)
      .single();

    const pledge = asRow<CrmPledgeRow>(pledgeRes.data);
    if (pledgeRes.error || !pledge) {
      return { data: null, error: pledgeRes.error ?? { message: 'Could not save pledge' } };
    }

    const instRes = await crmDb()
      .from('crm_pledge_installments')
      .insert(
        ordered.map((line) => ({
          nonprofit_id: input.nonprofitId,
          crm_pledge_id: pledge.id,
          sequence_number: line.sequenceNumber,
          due_date: line.dueDate,
          scheduled_amount: toCents(line.scheduledAmount) / 100,
          paid_amount: 0,
          status: 'scheduled',
        })),
      )
      .select(CRM_INSTALLMENT_COLUMNS)
      .limit(ordered.length);

    if (instRes.error) {
      const rollbackRes = await crmDb()
        .from('crm_pledges')
        .update({ deleted_at: new Date().toISOString(), status: 'cancelled' })
        .eq('id', pledge.id);
      if (rollbackRes.error) {
        return { data: null, error: rollbackRes.error };
      }
      return { data: null, error: instRes.error };
    }

    return {
      data: { ...pledge, installments: asArray<CrmPledgeInstallmentRow>(instRes.data) },
      error: null,
    };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function recordCrmInstallmentPayment(
  input: RecordCrmInstallmentPaymentInput,
): Promise<CrmApiWriteResult> {
  const paidCents = toCents(input.paidAmount);
  if (paidCents < 0) return { error: { message: 'Payment amount cannot be negative' } };
  if (!input.pledgeId || !input.installmentId) {
    return { error: { message: 'Missing pledge or installment id' } };
  }
  try {
    const currentRes = await crmDb()
      .from('crm_pledge_installments')
      .select('id, scheduled_amount')
      .eq('id', input.installmentId)
      .single();
    const current = asRow<{ scheduled_amount?: number }>(currentRes.data);
    if (currentRes.error || !current) {
      return { error: currentRes.error ?? { message: 'Installment not found' } };
    }

    const scheduledCents = toCents(current.scheduled_amount ?? 0);
    const nextStatus =
      paidCents >= scheduledCents && scheduledCents > 0
        ? 'paid'
        : paidCents > 0
          ? 'partially_paid'
          : 'scheduled';

    const updateRes = await crmDb()
      .from('crm_pledge_installments')
      .update({
        paid_amount: paidCents / 100,
        paid_at: paidCents > 0 ? input.paidAt : null,
        matched_donation_id: input.matchedDonationId ?? null,
        status: nextStatus,
      })
      .eq('id', input.installmentId);
    if (updateRes.error) return { error: updateRes.error };

    const allRes = await crmDb()
      .from('crm_pledge_installments')
      .select('scheduled_amount, paid_amount')
      .eq('crm_pledge_id', input.pledgeId)
      .is('deleted_at', null)
      .limit(DEFAULT_CRM_QUERY_LIMIT);
    if (allRes.error) return { error: allRes.error };

    const lines = asArray<{ scheduled_amount?: number; paid_amount?: number }>(allRes.data);
    const totalScheduled = lines.reduce((sum, r) => sum + toCents(r.scheduled_amount ?? 0), 0);
    const totalPaid = lines.reduce((sum, r) => sum + toCents(r.paid_amount ?? 0), 0);
    const pledgeStatus =
      totalPaid >= totalScheduled && totalScheduled > 0
        ? 'fulfilled'
        : totalPaid > 0
          ? 'partially_fulfilled'
          : 'active';

    const rollupRes = await crmDb()
      .from('crm_pledges')
      .update({ status: pledgeStatus })
      .eq('id', input.pledgeId);
    return { error: rollupRes.error };
  } catch (error) {
    return { error: asCrmError(error) };
  }
}

export async function listCrmMergeAudit(
  nonprofitId?: string,
  limit = DEFAULT_CRM_QUERY_LIMIT,
): Promise<CrmApiListResult<CrmMergeAuditRow>> {
  if (!nonprofitId) return { data: [], error: null };
  try {
    const res = await crmDb()
      .from('crm_merge_audit')
      .select(CRM_MERGE_AUDIT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('merged_at', { ascending: false })
      .limit(limit);
    if (res.error) return { data: [], error: res.error };
    return { data: asArray<CrmMergeAuditRow>(res.data), error: null };
  } catch (error) {
    return { data: [], error: asCrmError(error) };
  }
}

export async function approveDuplicateMerge(
  input: ApproveDuplicateMergeInput,
): Promise<CrmApiResult<CrmMergeAuditRow>> {
  if (!input.nonprofitId || !input.approvedByUserId) {
    return { data: null, error: { message: 'Explicit staff approval is required to merge' } };
  }
  if (!input.survivorId || !input.mergedId || input.survivorId === input.mergedId) {
    return { data: null, error: { message: 'Survivor and duplicate records must be distinct' } };
  }
  const reason = input.mergeReason.trim();
  if (!reason) {
    return { data: null, error: { message: 'Provide a merge reason for the audit log' } };
  }

  const isContact = input.entityKind === 'contact';
  const targetTable: AllowedCrmTable = isContact ? 'crm_contacts' : 'crm_organizations';

  try {
    const auditRes = await crmDb()
      .from('crm_merge_audit')
      .insert({
        nonprofit_id: input.nonprofitId,
        entity_kind: input.entityKind,
        survivor_contact_id: isContact ? input.survivorId : null,
        merged_contact_id: isContact ? input.mergedId : null,
        survivor_organization_id: isContact ? null : input.survivorId,
        merged_organization_id: isContact ? null : input.mergedId,
        merge_reason: reason,
        field_resolutions: input.fieldResolutions,
        reassigned_counts: input.reassignedCounts ?? {},
        merged_snapshot: input.mergedSnapshot,
        merged_by: input.approvedByUserId,
      })
      .select(CRM_MERGE_AUDIT_COLUMNS)
      .single();

    const audit = asRow<CrmMergeAuditRow>(auditRes.data);
    if (auditRes.error || !audit) {
      return { data: null, error: auditRes.error ?? { message: 'Could not record merge audit' } };
    }

    const softDeleteRes = await crmDb()
      .from(targetTable)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', input.mergedId);
    if (softDeleteRes.error) return { data: null, error: softDeleteRes.error };

    return { data: audit, error: null };
  } catch (error) {
    return { data: null, error: asCrmError(error) };
  }
}

export async function reverseDuplicateMerge(
  input: ReverseDuplicateMergeInput,
): Promise<CrmApiWriteResult> {
  if (!input.nonprofitId || !input.auditId || !input.reversedByUserId) {
    return { error: { message: 'Missing audit record or reviewer id' } };
  }
  try {
    const auditRes = await crmDb()
      .from('crm_merge_audit')
      .select(CRM_MERGE_AUDIT_COLUMNS)
      .eq('id', input.auditId)
      .eq('nonprofit_id', input.nonprofitId)
      .single();

    const audit = asRow<CrmMergeAuditRow>(auditRes.data);
    if (auditRes.error || !audit) {
      return { error: auditRes.error ?? { message: 'Merge audit record not found' } };
    }

    const isContact = audit.entity_kind === 'contact';
    const targetTable: AllowedCrmTable = isContact ? 'crm_contacts' : 'crm_organizations';
    const mergedId = isContact ? audit.merged_contact_id : audit.merged_organization_id;
    if (!mergedId) {
      return { error: { message: 'Audit record has no merged target to restore' } };
    }

    const restoreRes = await crmDb()
      .from(targetTable)
      .update({ deleted_at: null })
      .eq('id', mergedId);
    if (restoreRes.error) return { error: restoreRes.error };

    return { error: null };
  } catch (error) {
    return { error: asCrmError(error) };
  }
}
