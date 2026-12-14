/**
 * Every.org Partner Webhook receiver handler (`every-org-webhook`).
 *
 * Fires on final settlement for card, ACH, stock, crypto, and DAF grants.
 * Every.org grants to nonprofits are legally unrestricted 501(c)(3) cash grants;
 * any donor `designation` is stored as an advisory donor note and `fund` label,
 * while `financial_transactions.fund_type` is recorded as `'unrestricted'`.
 * Settled gifts idempotently resolve/upsert CRM contacts + identities (never
 * fabricating emails) and record Every.org hard credit, donor/employee soft
 * credit, and `every_org_payout` reconciliation metadata.
 * No `any`. No em dashes.
 */

import { getSupabaseClient } from '../domainRouter.ts';
import { realEmail } from '../importIdentity.ts';
import {
  buildEveryOrgReconciliationMeta,
  resolveOrUpsertEveryOrgContact,
} from './crmReconciliation.ts';

type DbError = { code?: string; message?: string } | null;
type Row = Record<string, unknown>;

interface SelectFilter {
  eq: (col: string, val: unknown) => SelectFilter;
  in: (col: string, vals: unknown[]) => SelectFilter;
  limit: (n: number) => SelectFilter;
  maybeSingle: () => PromiseLike<{ data: Row | null; error: DbError }>;
  then: PromiseLike<{ data: Row[] | null; error: DbError }>['then'];
}

export interface WebhookDbClient {
  from: (table: string) => {
    select?: (cols: string) => SelectFilter;
    insert?: (row: Row) => {
      select: (cols: string) => {
        maybeSingle: () => PromiseLike<{ data: Row | null; error: DbError }>;
      };
    };
    upsert?: (
      row: Row,
      opts: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: DbError }>;
  };
}

export interface EveryOrgWebhookDeps {
  readonly getSecret?: () => string;
  readonly getDb?: () => WebhookDbClient;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_HEADERS = { 'Content-Type': 'application/json' } as const;

const jsonRes = (status: number, body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

const uuidOrNull = (v: unknown): string | null => {
  const s = strOrNull(v);
  return s && UUID_RE.test(s) ? s : null;
};

function constantTimeEquals(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const max = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < max; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function readCallerSecret(req: Request): string {
  const urlSecret = new URL(req.url).searchParams.get('secret')?.trim() ?? '';
  if (urlSecret.length > 0) return urlSecret;
  const auth = req.headers.get('authorization')?.trim() ?? '';
  return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

function parsePartnerMetadata(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  for (const candidate of [
    raw.trim(),
    (() => {
      try {
        return atob(raw.trim());
      } catch {
        return '';
      }
    })(),
  ]) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // ignore non-JSON candidate
    }
  }
  return {};
}

function normalizeRecurring(raw: unknown): {
  isRecurring: boolean;
  interval: 'monthly' | 'quarterly' | 'yearly' | null;
} {
  const freq = (strOrNull(raw) ?? 'ONCE').toUpperCase();
  if (freq === 'MONTHLY') return { isRecurring: true, interval: 'monthly' };
  if (freq === 'QUARTERLY') return { isRecurring: true, interval: 'quarterly' };
  if (freq === 'YEARLY' || freq === 'ANNUAL') return { isRecurring: true, interval: 'yearly' };
  return { isRecurring: false, interval: null };
}

async function resolveTargetNonprofit(
  db: WebhookDbClient,
  metaNonprofitId: string | null,
  einRaw: string | null,
): Promise<{ id: string; name: string } | null> {
  if (metaNonprofitId) {
    const byId = await db.from('nonprofits').select!('id, name, ein')
      .eq('id', metaNonprofitId)
      .maybeSingle();
    const id = strOrNull(byId.data?.id);
    if (id) return { id, name: strOrNull(byId.data?.name) ?? id };
  }
  const digits = (einRaw ?? '').replace(/\D/g, '');
  if (digits.length !== 9) return null;
  const dashed = `${digits.slice(0, 2)}-${digits.slice(2)}`;
  const byEin = await db.from('nonprofits').select!('id, name, ein')
    .in('ein', [digits, dashed])
    .limit(1);
  const first = Array.isArray(byEin.data) ? byEin.data[0] : null;
  const id = strOrNull(first?.id);
  return id ? { id, name: strOrNull(first?.name) ?? id } : null;
}

export async function handleEveryOrgWebhook(
  req: Request,
  deps?: EveryOrgWebhookDeps,
): Promise<Response> {
  const expectedSecret = (
    deps?.getSecret ? deps.getSecret() : (Deno.env.get('EVERY_ORG_WEBHOOK_SECRET') ?? '')
  ).trim();
  if (!expectedSecret) {
    return jsonRes(503, { ok: false, error: 'Every.org webhook secret is not configured' });
  }
  const providedSecret = readCallerSecret(req);
  if (!providedSecret || !constantTimeEquals(providedSecret, expectedSecret)) {
    return jsonRes(401, { ok: false, error: 'Unauthorized webhook caller' });
  }
  if (req.method !== 'POST') {
    return jsonRes(405, { ok: false, error: 'Method not allowed' });
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = (await req.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonRes(400, { ok: false, error: 'Webhook payload must be a JSON object' });
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return jsonRes(400, { ok: false, error: 'Invalid JSON payload' });
  }

  const chargeId = strOrNull(payload.chargeId);
  const rawAmount = Number(payload.amount);
  const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) / 100 : NaN;
  if (!chargeId || !(amount > 0)) {
    return jsonRes(400, { ok: false, error: 'Webhook requires chargeId and positive amount' });
  }

  const meta = parsePartnerMetadata(payload.partnerMetadata);
  const toNonprofit =
    payload.toNonprofit && typeof payload.toNonprofit === 'object'
      ? (payload.toNonprofit as Record<string, unknown>)
      : {};
  const db = deps?.getDb ? deps.getDb() : (getSupabaseClient() as unknown as WebhookDbClient);
  const nonprofit = await resolveTargetNonprofit(
    db,
    strOrNull(meta.nonprofit_id),
    strOrNull(toNonprofit.ein),
  );
  if (!nonprofit) {
    return jsonRes(200, { ok: true, recorded: false, reason: 'unmatched_nonprofit' });
  }

  const currencyRaw = (strOrNull(payload.currency) ?? 'USD').toUpperCase();
  const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : 'USD';
  const dateStr = strOrNull(payload.donationDate) ?? '';
  const receivedDate = /^\d{4}-\d{2}-\d{2}/.test(dateStr)
    ? dateStr.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const sourceUpdatedAt = /^\d{4}-\d{2}-\d{2}T/.test(dateStr) ? dateStr : new Date().toISOString();
  const recurring = normalizeRecurring(payload.frequency);
  const rawProgram = strOrNull(meta.program_id);
  const programId = uuidOrNull(rawProgram);
  const designation =
    strOrNull(payload.designation) ??
    strOrNull(meta.designation) ??
    (!programId ? rawProgram : null);
  const firstName = strOrNull(payload.firstName);
  const lastName = strOrNull(payload.lastName);
  const donorName = [firstName, lastName].filter(Boolean).join(' ').trim() || null;
  const paymentMethod = (strOrNull(payload.paymentMethod) ?? 'every_org').toLowerCase();
  const advisoryNote = designation
    ? `Every.org settled unrestricted 501(c)(3) cash grant; advisory donor designation: ${designation}`
    : 'Every.org settled unrestricted 501(c)(3) cash grant';

  const explicitDonorId = uuidOrNull(meta.donor_id);
  let crmContactId = uuidOrNull(meta.crm_contact_id);
  let donorEmail = realEmail(payload.email);

  if (!explicitDonorId) {
    const resolved = await resolveOrUpsertEveryOrgContact(db, {
      nonprofitId: nonprofit.id,
      chargeId,
      firstName,
      lastName,
      rawEmail: payload.email,
      everyOrgDonorId:
        strOrNull(payload.donorId) ??
        strOrNull(payload.userId) ??
        strOrNull(payload.supporterId) ??
        strOrNull(meta.every_org_donor_id),
      metaConnectorId: uuidOrNull(meta.connector_id),
      sourceUpdatedAt,
    });
    crmContactId = resolved.crmContactId ?? crmContactId;
    donorEmail = resolved.donorEmail;
  }

  const payoutDateRaw = strOrNull(payload.payoutDate) ?? strOrNull(meta.payout_date);
  const reconciliationMeta = buildEveryOrgReconciliationMeta({
    chargeId,
    partnerDonationId: strOrNull(payload.partnerDonationId),
    amount,
    netAmount: numOrNull(payload.netAmount),
    currency,
    paymentMethod,
    payoutId:
      strOrNull(payload.payoutId) ?? strOrNull(payload.disbursementId) ?? strOrNull(meta.payout_id),
    payoutDate:
      payoutDateRaw && /^\d{4}-\d{2}-\d{2}/.test(payoutDateRaw) ? payoutDateRaw.slice(0, 10) : null,
    crmContactId,
    donorId: explicitDonorId,
    donorName,
    donorEmail,
    employerName: strOrNull(payload.employerName) ?? strOrNull(meta.employer_name),
  });

  const insertRes = await db.from('donations').insert!({
    nonprofit_id: nonprofit.id,
    profile_id: uuidOrNull(meta.donor_profile_id ?? meta.profile_id),
    donor_id: explicitDonorId,
    crm_contact_id: crmContactId,
    program_id: programId,
    amount,
    currency,
    status: 'completed',
    source: 'every.org',
    integration_source: 'every.org',
    external_id: chargeId,
    gift_type: 'every_org_grant',
    fund: designation,
    note: advisoryNote,
    payment_method: paymentMethod,
    donor_email: donorEmail,
    donor_name: donorName,
    is_recurring: recurring.isRecurring,
    recurring_interval: recurring.interval,
    received_date: receivedDate,
    reconciliation_meta: reconciliationMeta,
    raw_data: {
      chargeId,
      partnerDonationId: strOrNull(payload.partnerDonationId),
      amount: payload.amount,
      netAmount: payload.netAmount ?? null,
      currency,
      frequency: strOrNull(payload.frequency),
      donationDate: strOrNull(payload.donationDate),
      paymentMethod: strOrNull(payload.paymentMethod),
      designation,
      toNonprofit,
      partnerMetadata: meta,
    },
  })
    .select('id')
    .maybeSingle();

  const duplicate = insertRes.error?.code === '23505';
  if (insertRes.error && !duplicate) {
    return jsonRes(500, { ok: false, error: 'Failed to record Every.org donation' });
  }

  const ledgerRes = await db.from('financial_transactions').upsert!(
    {
      nonprofit_id: nonprofit.id,
      crm_contact_id: crmContactId,
      amount,
      currency,
      transaction_type: 'income',
      category: 'donation',
      fund_type: 'unrestricted',
      transaction_date: receivedDate,
      description: advisoryNote,
      source: 'every.org',
      external_id: chargeId,
      external_type: 'every_org_charge',
      status: 'completed',
      reconciliation_meta: reconciliationMeta,
    },
    { onConflict: 'nonprofit_id,source,external_id', ignoreDuplicates: true },
  );
  if (ledgerRes.error) {
    return jsonRes(500, { ok: false, error: 'Failed to record Every.org ledger entry' });
  }

  return jsonRes(200, {
    ok: true,
    recorded: true,
    duplicate,
    nonprofitId: nonprofit.id,
    donationId: strOrNull(insertRes.data?.id),
    crmContactId,
    chargeId,
  });
}
