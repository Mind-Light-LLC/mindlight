/**
 * Provider pledge payloads -> canonical pledge + installment schedule, and the
 * DB row projections for public.pledges / public.pledge_installments.
 *
 * A pledge is an unconditional promise to give. Under GAAP it is revenue when
 * promised and the unpaid balance is contributions receivable. None of our six
 * CRM adapters read one before this, so the entire receivable was invisible.
 *
 * UNVERIFIED AGAINST LIVE ACCOUNTS, like every mapper in this directory. Each
 * provider is read through a superset of its plausible field names so a shape
 * difference degrades to a missing field rather than a wrong one. Confirming
 * the real shapes is Slice 0 and it is still open.
 *
 * The rule that shapes this file: `is_conditional` is left UNDEFINED unless the
 * provider positively says. A conditional promise is not revenue and not a
 * receivable, so defaulting it to false would overstate income. Undetermined
 * pledges are counted and reported as a gap instead of quietly recognized.
 */
import {
  type GiftDesignation,
  designationList,
  id,
  money,
  rec,
  sourceRecord,
  str,
} from './canonical.ts';

export interface CanonicalPledgeInstallment {
  external_id?: string;
  due_date?: string;
  amount: number;
  received_amount?: number;
  received_at?: string;
}

export interface CanonicalPledge {
  external_id: string;
  donor_external_id?: string;
  donor_name?: string;
  /** The date the promise was made: the revenue recognition date. */
  promised_at?: string;
  total_amount: number;
  received_amount?: number;
  /** Undefined means the provider did not say. Never guessed. */
  is_conditional?: boolean;
  condition_description?: string;
  fund?: string;
  campaign?: string;
  appeal?: string;
  designations?: GiftDesignation[];
  status?: string;
  expected_final_date?: string;
  installments?: CanonicalPledgeInstallment[];
  source_updated_at?: string;
  /**
   * The provider's pledge exactly as it arrived, before any mapping. Same
   * contract as CanonicalGift.source_record: the FULL record, not a diff of
   * unmapped keys, so a mapper improved later can re-derive the receivable
   * from a provider the org may have since cancelled.
   */
  source_record?: Record<string, unknown>;
}

export type PledgeStatus = 'active' | 'fulfilled' | 'written_off' | 'cancelled';
export type InstallmentStatus = 'scheduled' | 'received' | 'past_due' | 'written_off';

/** Provider status text onto the CHECK set on public.pledges. */
export function normalizePledgeStatus(
  raw: string | undefined,
  total = 0,
  received = 0,
): PledgeStatus {
  const s = (raw || '').toLowerCase();
  if (s.includes('written') || s.includes('write')) return 'written_off';
  if (s.includes('cancel') || s.includes('void')) return 'cancelled';
  if (s.includes('complet') || s.includes('fulfil') || s.includes('paid')) return 'fulfilled';
  // No usable status: a fully paid pledge is fulfilled, anything else is live.
  if (!s && total > 0 && received >= total) return 'fulfilled';
  return 'active';
}

/**
 * Installment status from the schedule itself. `asOf` is injected rather than
 * read from the clock so the projection stays pure and testable.
 */
export function installmentStatus(
  inst: CanonicalPledgeInstallment,
  asOf: string,
): InstallmentStatus {
  const received = inst.received_amount ?? 0;
  if (received >= inst.amount && inst.amount > 0) return 'received';
  if (inst.due_date && inst.due_date < asOf) return 'past_due';
  return 'scheduled';
}

/** Read an installment schedule under any of the names these CRMs use. */
function installments(raw: Record<string, unknown>): CanonicalPledgeInstallment[] | undefined {
  const candidates =
    raw.installments ??
    raw.Installments ??
    raw.PledgeInstallments ??
    raw.pledge_payments ??
    raw.payments ??
    raw.schedule;
  if (!Array.isArray(candidates)) return undefined;

  const out: CanonicalPledgeInstallment[] = [];
  for (const c of candidates) {
    const i = rec(c);
    const amount = money(i.Amount ?? i.amount ?? i.scheduled_amount);
    if (!amount) continue;
    out.push({
      external_id: str(i.Id) ?? str(i.id),
      due_date: str(i.DueDate) ?? str(i.due_date) ?? str(i.date) ?? str(i.scheduled_date),
      amount,
      received_amount:
        i.ReceivedAmount !== undefined ||
        i.received_amount !== undefined ||
        i.paid_amount !== undefined
          ? money(i.ReceivedAmount ?? i.received_amount ?? i.paid_amount)
          : undefined,
      received_at: str(i.ReceivedDate) ?? str(i.received_date) ?? str(i.paid_date),
    });
  }
  return out.length ? out : undefined;
}

/**
 * Conditionality, only when the provider positively says so.
 *
 * Returns undefined for "not stated", which is the common case: most CRMs do
 * not model the ASU 2018-08 barrier concept at all. The statement engine then
 * excludes the pledge rather than recognizing revenue we cannot support.
 */
function conditional(raw: Record<string, unknown>): boolean | undefined {
  const flag = raw.is_conditional ?? raw.IsConditional ?? raw.conditional ?? raw.Conditional;
  if (typeof flag === 'boolean') return flag;
  const text = str(raw.pledge_type) ?? str(raw.PledgeType) ?? str(raw.type);
  if (!text) return undefined;
  const t = text.toLowerCase();
  // "unconditional" CONTAINS "conditional", so this order is load-bearing.
  // Checking the other way round marks every unconditional promise conditional
  // and quietly withholds a receivable the org is genuinely owed.
  if (t.includes('unconditional')) return false;
  if (t.includes('conditional') || t.includes('contingent')) return true;
  return undefined;
}

function common(raw: Record<string, unknown>): Partial<CanonicalPledge> {
  const designations = designationList(
    raw.Designations ?? raw.designations ?? raw.gift_allocations ?? raw.allocations,
  );
  const first = designations?.[0];
  return {
    designations,
    fund: first?.fund ?? str(raw.fund_name) ?? str(raw.fund) ?? str(raw.gl_code),
    campaign: first?.campaign ?? str(raw.campaign_name) ?? str(raw.campaign),
    appeal: first?.appeal ?? str(raw.appeal_name) ?? str(raw.appeal),
    is_conditional: conditional(raw),
    condition_description: str(raw.condition) ?? str(raw.condition_description),
    installments: installments(raw),
  };
}

// ── Little Green Light ────────────────────────────────────────────────────

export function mapLglPledge(raw: unknown): CanonicalPledge {
  const r = rec(raw);
  const total = money(r.amount ?? r.pledge_amount ?? r.total_amount);
  const received = money(r.received_amount ?? r.paid_amount ?? 0);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id) || id(r.pledge_id),
    donor_external_id: str(r.constituent_id),
    promised_at: str(r.pledge_date) ?? str(r.date) ?? str(r.created_at),
    total_amount: total,
    received_amount: received,
    expected_final_date: str(r.end_date) ?? str(r.final_payment_date),
    status: normalizePledgeStatus(str(r.status) ?? str(r.pledge_status), total, received),
    source_updated_at: str(r.updated_at),
    ...common(r),
  };
}

// ── Bloomerang ────────────────────────────────────────────────────────────

export function mapBloomerangPledge(raw: unknown): CanonicalPledge {
  const r = rec(raw);
  const total = money(r.Amount ?? r.TotalAmount);
  const received = money(r.AmountPaid ?? r.PaidAmount ?? 0);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.Id),
    donor_external_id: str(r.AccountId) ?? str(r.ConstituentId),
    donor_name: str(r.ConstituentName),
    promised_at: str(r.Date) ?? str(r.PledgeDate),
    total_amount: total,
    received_amount: received,
    status: normalizePledgeStatus(str(r.Status), total, received),
    ...common(r),
  };
}

// ── Blackbaud SKY (Raiser's Edge NXT) ─────────────────────────────────────

export function mapBlackbaudPledge(raw: unknown): CanonicalPledge {
  const r = rec(raw);
  const total = money(rec(r.amount).value ?? r.amount);
  const received = money(
    rec(r.balance).value !== undefined ? total - money(rec(r.balance).value) : 0,
  );
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    donor_external_id: str(r.constituent_id),
    promised_at: str(r.date),
    total_amount: total,
    received_amount: received,
    status: normalizePledgeStatus(str(r.gift_status), total, received),
    // SKY returns fund / campaign / appeal as ids, not names. Kept as-is and
    // resolved separately; a raw id in the fund column is visibly wrong, which
    // is better than a blank that looks intentional.
    fund: str(r.fund_id),
    campaign: str(r.campaign_id),
    appeal: str(r.appeal_id),
    source_updated_at: str(r.date_modified),
    installments: installments(r),
    is_conditional: conditional(r),
  };
}

// ── DonorPerfect ──────────────────────────────────────────────────────────

export function mapDonorPerfectPledge(raw: unknown): CanonicalPledge {
  const r = rec(raw);
  const total = money(r.total_pledge ?? r.pledge_amount ?? r.amount);
  const received = money(r.pledge_paid ?? r.amount_paid ?? 0);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.pledge_id) || id(r.gift_id),
    donor_external_id: str(r.donor_id),
    promised_at: str(r.start_date) ?? str(r.gift_date) ?? str(r.date),
    total_amount: total,
    received_amount: received,
    expected_final_date: str(r.end_date),
    status: normalizePledgeStatus(str(r.status), total, received),
    ...common(r),
  };
}
