/**
 * Every.org CRM donor resolution and hard/soft credit + payout reconciliation helpers.
 *
 * Settled Every.org gifts grant legal hard credit to Every.org (501(c)(3) intermediary)
 * and stewardship soft credit to the underlying individual donor or employee.
 * Never fabricates placeholder emails when a donor has no real email address.
 * No `any`. No em dashes.
 */

import { realEmail } from '../importIdentity.ts';
import type { WebhookDbClient } from './webhookHandler.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVERY_ORG_LEGAL_NAME = 'Every.org';
const EVERY_ORG_PROVIDER = 'every.org';

const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

const uuidOrNull = (v: unknown): string | null => {
  const s = strOrNull(v);
  return s && UUID_RE.test(s) ? s : null;
};

export interface EveryOrgContactInput {
  readonly nonprofitId: string;
  readonly chargeId: string;
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly rawEmail: unknown;
  readonly everyOrgDonorId: string | null;
  readonly metaConnectorId: string | null;
  readonly sourceUpdatedAt: string;
}

export interface ResolvedDonorContact {
  readonly crmContactId: string | null;
  readonly donorEmail: string | null;
  readonly identityRecorded: boolean;
}

async function resolveConnectorId(
  db: WebhookDbClient,
  nonprofitId: string,
  metaConnectorId: string | null,
): Promise<string | null> {
  if (metaConnectorId) return metaConnectorId;
  const conn = await db.from('integration_connectors').select!('id')
    .eq('nonprofit_id', nonprofitId)
    .in('provider', [EVERY_ORG_PROVIDER, 'every_org'])
    .limit(1);
  const first = Array.isArray(conn.data) ? conn.data[0] : null;
  return uuidOrNull(first?.id);
}

/**
 * Idempotently resolves or inserts a `crm_contacts` row and upserts its
 * `crm_contact_identities` mapping when no `donor_id` was provided.
 * Never invents fake or `@mindlight.local` emails.
 */
export async function resolveOrUpsertEveryOrgContact(
  db: WebhookDbClient,
  params: EveryOrgContactInput,
): Promise<ResolvedDonorContact> {
  const donorEmail = realEmail(params.rawEmail);
  const { nonprofitId, chargeId, firstName, lastName, everyOrgDonorId } = params;
  if (!donorEmail && !firstName && !lastName && !everyOrgDonorId) {
    return { crmContactId: null, donorEmail: null, identityRecorded: false };
  }

  const identityType = everyOrgDonorId ? 'donor' : donorEmail ? 'email' : 'charge_donor';
  const identityExternalId = everyOrgDonorId ?? donorEmail?.toLowerCase() ?? chargeId;

  let crmContactId: string | null = null;
  const byIdentity = await db.from('crm_contact_identities').select!('crm_contact_id')
    .eq('nonprofit_id', nonprofitId)
    .eq('provider', EVERY_ORG_PROVIDER)
    .eq('external_type', identityType)
    .eq('external_id', identityExternalId)
    .maybeSingle();
  crmContactId = uuidOrNull(byIdentity.data?.crm_contact_id);

  if (!crmContactId && donorEmail) {
    const byEmail = await db.from('crm_contacts').select!('id')
      .eq('nonprofit_id', nonprofitId)
      .eq('email', donorEmail)
      .maybeSingle();
    crmContactId = uuidOrNull(byEmail.data?.id);
  }

  const connectorId = await resolveConnectorId(db, nonprofitId, params.metaConnectorId);
  if (!crmContactId) {
    const insertContact = await db.from('crm_contacts').insert!({
      nonprofit_id: nonprofitId,
      first_name: firstName,
      last_name: lastName,
      email: donorEmail,
      donor_type: 'individual',
      entity_type: 'person',
      connector_id: connectorId,
      source_updated_at: params.sourceUpdatedAt,
      mapping_version: 'canonical-v1',
      raw_data: {
        source: EVERY_ORG_PROVIDER,
        every_org_donor_id: everyOrgDonorId,
        last_charge_id: chargeId,
      },
    })
      .select('id')
      .maybeSingle();
    if (insertContact.error?.code === '23505' && donorEmail) {
      const retry = await db.from('crm_contacts').select!('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('email', donorEmail)
        .maybeSingle();
      crmContactId = uuidOrNull(retry.data?.id);
    } else if (!insertContact.error) {
      crmContactId = uuidOrNull(insertContact.data?.id);
    }
  }

  let identityRecorded = false;
  if (crmContactId && connectorId) {
    const idUpsert = await db.from('crm_contact_identities').upsert!(
      {
        nonprofit_id: nonprofitId,
        crm_contact_id: crmContactId,
        connector_id: connectorId,
        provider: EVERY_ORG_PROVIDER,
        external_id: identityExternalId,
        external_type: identityType,
        is_primary_identity: identityType === 'donor',
        source_updated_at: params.sourceUpdatedAt,
        mapping_version: 'canonical-v1',
        raw_data: { chargeId, everyOrgDonorId },
      },
      { onConflict: 'connector_id,external_type,external_id' },
    );
    identityRecorded = !idUpsert.error;
  }

  return { crmContactId, donorEmail, identityRecorded };
}

export interface EveryOrgReconciliationMetaInput {
  readonly chargeId: string;
  readonly partnerDonationId: string | null;
  readonly amount: number;
  readonly netAmount: number | null;
  readonly currency: string;
  readonly paymentMethod: string;
  readonly payoutId: string | null;
  readonly payoutDate: string | null;
  readonly crmContactId: string | null;
  readonly donorId: string | null;
  readonly donorName: string | null;
  readonly donorEmail: string | null;
  readonly employerName: string | null;
}

/**
 * Builds `every_org_payout` reconciliation metadata carrying Every.org legal
 * hard credit and underlying individual/employee donor soft credit.
 */
export function buildEveryOrgReconciliationMeta(
  params: EveryOrgReconciliationMetaInput,
): Record<string, unknown> {
  const isEmployee = Boolean(params.employerName);
  const hasSoftCreditee = Boolean(
    params.crmContactId || params.donorId || params.donorName || params.donorEmail,
  );
  return {
    reconciliation_kind: 'every_org_payout',
    payout_provider: EVERY_ORG_PROVIDER,
    payout_status: params.payoutId ? 'batched' : 'pending_payout_match',
    payout_id: params.payoutId,
    payout_date: params.payoutDate,
    charge_id: params.chargeId,
    partner_donation_id: params.partnerDonationId,
    gross_amount: params.amount,
    net_amount: params.netAmount,
    currency: params.currency,
    payment_method: params.paymentMethod,
    hard_credit: {
      entity_name: EVERY_ORG_LEGAL_NAME,
      entity_type: 'intermediary_501c3',
      source: EVERY_ORG_PROVIDER,
      amount: params.amount,
      currency: params.currency,
      tax_receipt_issuer: EVERY_ORG_PROVIDER,
    },
    soft_credit: hasSoftCreditee
      ? {
          credit_role: isEmployee ? 'employee_donor' : 'individual_donor',
          credit_reason: isEmployee ? 'matching_gift' : 'solicited',
          crm_contact_id: params.crmContactId,
          donor_id: params.donorId,
          donor_name: params.donorName,
          donor_email: params.donorEmail,
          employer_name: params.employerName,
          amount: params.amount,
          currency: params.currency,
        }
      : null,
  };
}
