/**
 * Canonical pledge -> public.pledges / public.pledge_installments rows.
 *
 * Same contract as rows.ts: pure, provider-agnostic, unit-tested, so every
 * adapter writes identical columns and adding a provider is "map -> project ->
 * upsert".
 */
import type { RowContext } from './rows.ts';
import { type CanonicalPledge, installmentStatus, normalizePledgeStatus } from './pledges.ts';

/** Counts a sync needs to report honestly, rather than silently absorbing. */
export interface PledgeProjectionSummary {
  total: number;
  /** Pledges whose conditionality the provider did not state. */
  undetermined: number;
  /** Pledges the provider positively marked conditional. Not receivables. */
  conditional: number;
  /** Pledges with no installment schedule, so no maturity detail. */
  withoutSchedule: number;
}

export function pledgeRow(
  p: CanonicalPledge,
  ctx: RowContext,
  source: string,
  crmContactId?: string | null,
): Record<string, unknown> {
  return {
    nonprofit_id: ctx.nonprofitId,
    connector_id: ctx.connectorId,
    source,
    external_id: p.external_id,
    crm_contact_id: crmContactId ?? null,
    donor_external_id: p.donor_external_id ?? null,
    donor_name: p.donor_name ?? null,
    promised_at: p.promised_at ?? null,
    total_amount: p.total_amount,
    received_amount: p.received_amount ?? 0,
    // Left null when the provider did not say. See pledges.ts: guessing false
    // would recognize revenue on a promise that may never become one.
    is_conditional: p.is_conditional ?? null,
    condition_description: p.condition_description ?? null,
    fund: p.fund ?? null,
    campaign: p.campaign ?? null,
    appeal: p.appeal ?? null,
    designations: p.designations ?? [],
    // restriction_type is deliberately NOT set here. It needs a crm_fund_map to
    // turn a fund name into a restriction; a name alone is not evidence.
    status: normalizePledgeStatus(p.status, p.total_amount, p.received_amount ?? 0),
    expected_final_date: p.expected_final_date ?? null,
    source_system: source,
    source_record_id: p.external_id,
    last_sync_run_id: ctx.runId,
    raw_data: {
      source,
      donor_external_id: p.donor_external_id ?? null,
      // The provider payload verbatim, same as rows.ts: whatever the pledge
      // mapper could not place still reaches the row instead of being lost.
      source_record: p.source_record ?? null,
    },
    updated_at: ctx.now,
  };
}

export function pledgeInstallmentRows(
  p: CanonicalPledge,
  ctx: RowContext,
  pledgeId: string,
  source: string,
  asOf: string,
): Record<string, unknown>[] {
  return (p.installments ?? []).map((inst, index) => ({
    nonprofit_id: ctx.nonprofitId,
    pledge_id: pledgeId,
    // Position in the provider's schedule. The stable upsert key when the
    // provider gives its installments no ids of their own, which is common.
    sequence_number: index,
    external_id: inst.external_id ?? null,
    due_date: inst.due_date ?? null,
    amount: inst.amount,
    received_amount: inst.received_amount ?? 0,
    received_at: inst.received_at ?? null,
    status: installmentStatus(inst, asOf),
    source_system: source,
    source_record_id: inst.external_id ?? null,
    updated_at: ctx.now,
  }));
}

/**
 * What a caller must be told about a batch of pledges before trusting the
 * receivable derived from it.
 */
export function summarizePledges(pledges: CanonicalPledge[]): PledgeProjectionSummary {
  let undetermined = 0;
  let conditional = 0;
  let withoutSchedule = 0;

  for (const p of pledges) {
    if (p.is_conditional === undefined) undetermined += 1;
    else if (p.is_conditional) conditional += 1;
    if (!p.installments?.length) withoutSchedule += 1;
  }

  return { total: pledges.length, undetermined, conditional, withoutSchedule };
}

/** The summary as sentences, in the same voice as the provenance layer. */
export function pledgeGaps(summary: PledgeProjectionSummary): string[] {
  const gaps: string[] = [];

  if (summary.undetermined > 0) {
    gaps.push(
      `${summary.undetermined} of ${summary.total} pledges do not say whether they are conditional, ` +
        'because the CRM does not record it. They are excluded from contributions receivable until ' +
        'someone confirms they are unconditional, since a conditional promise is not revenue.',
    );
  }

  if (summary.conditional > 0) {
    gaps.push(
      `${summary.conditional} pledge(s) are conditional and are correctly excluded from ` +
        'contributions receivable; they become revenue only once the condition is met.',
    );
  }

  if (summary.withoutSchedule > 0) {
    gaps.push(
      `${summary.withoutSchedule} pledge(s) carry no payment schedule, so they cannot be split into ` +
        'current and non-current on the maturity schedule.',
    );
  }

  return gaps;
}
