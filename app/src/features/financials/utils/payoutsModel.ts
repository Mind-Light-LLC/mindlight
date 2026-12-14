/**
 * Pure view-model for the Payouts tab.
 *
 * Maps the stripe-api connect-account-status read (plus donation rows) to
 * panel state, and normalizes the list-payouts read (added 2026-08-17) into
 * settlement rows. The model never fabricates a balance; honest states only.
 */

export interface PayoutsStatusResult {
  connected: boolean;
  chargesEnabled?: boolean | null;
  detailsSubmitted?: boolean | null;
  payoutsEnabled?: boolean | null;
}

export type PayoutsHealth =
  | { kind: 'not_connected' }
  | {
      kind: 'connected';
      chargesEnabled: boolean;
      payoutsEnabled: boolean;
      detailsSubmitted: boolean;
    }
  /** 403: the viewer is not a billing admin; the read is intentionally refused. */
  | { kind: 'forbidden' }
  /** The live read failed; chargesEnabled is the last-known nonprofits row value. */
  | { kind: 'stale'; chargesEnabled: boolean | null };

export interface PayoutsHealthInput {
  /** Resolved connect-account-status payload, when the read succeeded. */
  status?: PayoutsStatusResult | null;
  /** HTTP status from a failed read, when one is known. */
  errorStatus?: number | null;
  /** True when the read threw (with or without an HTTP status). */
  failed?: boolean;
  /** Last-known nonprofits.charges_enabled for the stale fallback. */
  chargesEnabledFallback?: boolean | null;
}

export function derivePayoutsHealth(input: PayoutsHealthInput): PayoutsHealth {
  if (input.errorStatus === 403) return { kind: 'forbidden' };
  if (input.failed || (input.errorStatus !== undefined && input.errorStatus !== null)) {
    return { kind: 'stale', chargesEnabled: input.chargesEnabledFallback ?? null };
  }
  const status = input.status;
  if (!status || status.connected !== true) return { kind: 'not_connected' };
  return {
    kind: 'connected',
    chargesEnabled: status.chargesEnabled === true,
    payoutsEnabled: status.payoutsEnabled === true,
    detailsSubmitted: status.detailsSubmitted === true,
  };
}

export interface DonationRowLike {
  amount: number | string | null;
  created_at: string | null;
  status: string | null;
}

export interface ReceivedSummary {
  thisMonth: number;
  total: number;
  count: number;
}

/**
 * Completed rows only: refunded, pending, failed, and disputed rows are
 * excluded from totals and labeled in the feed instead. `now` is injectable
 * for tests; production callers omit it.
 */
export function summarizeReceived(
  donations: DonationRowLike[],
  now: Date = new Date(),
): ReceivedSummary {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  let thisMonth = 0;
  let total = 0;
  let count = 0;
  for (const donation of donations) {
    if (donation.status !== 'completed') continue;
    const amount = Number.parseFloat(String(donation.amount ?? 0));
    if (!Number.isFinite(amount)) continue;
    total += amount;
    count += 1;
    if (donation.created_at && new Date(donation.created_at) >= startOfMonth) {
      thisMonth += amount;
    }
  }
  return { thisMonth, total, count };
}

/** One Stripe -> bank settlement, amounts already in dollars (edge converts). */
export interface PayoutRow {
  id: string;
  amount: number;
  currency: string;
  status: string;
  arrivalDate: string | null;
  created: string | null;
  method: string | null;
  description: string | null;
}

/**
 * Normalize the list-payouts payload. Tolerates the envelope being the raw
 * result or { data }, and refuses to invent rows: anything without an id is
 * dropped rather than rendered as a settlement that does not exist.
 */
export function normalizePayouts(payload: unknown): PayoutRow[] {
  const record = (payload ?? {}) as { payouts?: unknown; data?: { payouts?: unknown } };
  const raw = Array.isArray(record.payouts)
    ? record.payouts
    : Array.isArray(record.data?.payouts)
      ? record.data.payouts
      : [];
  return raw
    .map((p) => {
      const row = (p ?? {}) as Record<string, unknown>;
      const amount = Number(row.amount);
      return {
        id: String(row.id ?? ''),
        amount: Number.isFinite(amount) ? amount : 0,
        currency: String(row.currency ?? 'usd'),
        status: String(row.status ?? 'unknown'),
        arrivalDate: typeof row.arrivalDate === 'string' ? row.arrivalDate : null,
        created: typeof row.created === 'string' ? row.created : null,
        method: typeof row.method === 'string' ? row.method : null,
        description: typeof row.description === 'string' ? row.description : null,
      };
    })
    .filter((row) => row.id !== '');
}
