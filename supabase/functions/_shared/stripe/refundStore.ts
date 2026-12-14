// Supabase-backed ReversalStore for refundEvents.ts. Every read and write
// checks its error and throws, so a failed write marks the webhook event
// failed and Stripe retries it instead of the drift going unseen.
import type { DonationMoneyRow, ReversalStore } from './refundEvents.ts';

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

/** The slices of the supabase-js query builder this store uses. */
interface SelectChain {
  eq(column: string, value: string): SelectChain;
  maybeSingle(): PromiseLike<QueryResult>;
}

interface UpdateChain {
  eq(column: string, value: string): PromiseLike<QueryResult>;
}

export interface ReversalClient {
  from(table: string): {
    select(columns: string): SelectChain;
    update(values: Record<string, unknown>): UpdateChain;
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const DONATION_COLUMNS =
  'id, nonprofit_id, amount, status, stripe_payment_intent_id, reconciliation_meta';

function toDonation(raw: Record<string, unknown>): DonationMoneyRow | null {
  if (typeof raw.id !== 'string' || typeof raw.nonprofit_id !== 'string') return null;
  const amount = Number(raw.amount);
  return {
    id: raw.id,
    nonprofitId: raw.nonprofit_id,
    amount: Number.isFinite(amount) ? amount : 0,
    status: typeof raw.status === 'string' ? raw.status : null,
    paymentIntentId:
      typeof raw.stripe_payment_intent_id === 'string' ? raw.stripe_payment_intent_id : null,
    meta: asRecord(raw.reconciliation_meta),
  };
}

export function createSupabaseReversalStore(supabase: ReversalClient): ReversalStore {
  async function findBy(column: string, value: string): Promise<DonationMoneyRow | null> {
    const { data, error } = await supabase
      .from('donations')
      .select(DONATION_COLUMNS)
      .eq(column, value)
      .maybeSingle();
    if (error) throw new Error(`donations lookup by ${column} failed: ${error.message}`);
    return data ? toDonation(asRecord(data)) : null;
  }

  async function update(
    table: string,
    values: Record<string, unknown>,
    column: string,
    value: string,
  ): Promise<void> {
    const { error } = await supabase.from(table).update(values).eq(column, value);
    if (error) throw new Error(`${table} refund update failed: ${error.message}`);
  }

  return {
    async findDonation({ chargeId, paymentIntentId }) {
      const byCharge = chargeId ? await findBy('stripe_charge_id', chargeId) : null;
      if (byCharge) return byCharge;
      return paymentIntentId ? await findBy('stripe_payment_intent_id', paymentIntentId) : null;
    },

    async updateDonation(id, patch) {
      await update(
        'donations',
        { status: patch.status, note: patch.note, reconciliation_meta: patch.meta },
        'id',
        id,
      );
    },

    async netLedgerRow({ nonprofitId, paymentIntentId, net, status, meta }) {
      const { data, error } = await supabase
        .from('financial_transactions')
        .select('id, reconciliation_meta')
        .eq('nonprofit_id', nonprofitId)
        .eq('source', 'stripe')
        .eq('external_id', paymentIntentId)
        .maybeSingle();
      if (error) throw new Error(`financial_transactions lookup failed: ${error.message}`);
      const row = data ? asRecord(data) : null;
      if (!row || typeof row.id !== 'string') return false;
      await update(
        'financial_transactions',
        {
          amount: net,
          status,
          reconciliation_meta: { ...asRecord(row.reconciliation_meta), ...meta },
          updated_at: new Date().toISOString(),
        },
        'id',
        row.id,
      );
      return true;
    },

    async updateTicketRefund(paymentIntentId, isFull, refundedDollars) {
      await update(
        'event_ticket_orders',
        {
          payment_status: isFull ? 'refunded' : 'completed',
          refund_status: isFull ? 'refunded' : 'partially_refunded',
        },
        'stripe_payment_intent_id',
        paymentIntentId,
      );
      await update(
        'event_tickets',
        {
          payment_status: isFull ? 'refunded' : 'completed',
          notes: `Refunded $${refundedDollars.toFixed(2)}`,
        },
        'stripe_payment_intent_id',
        paymentIntentId,
      );
    },
  };
}
