/** Paperwork review only. The selected threshold does not establish filing eligibility. */
export const DEFAULT_PAPERWORK_REVIEW_THRESHOLD_USD = 600;

/** `vendors.w9_status`, as the live column actually spells it. */
export type W9Status = 'received' | 'requested' | 'not_requested';

export type ObligationState =
  /** Over threshold, no W-9 asked for. The urgent one. */
  | 'w9_missing'
  /** Over threshold, W-9 requested and not yet returned. Chase it. */
  | 'w9_awaited'
  /** Meets the review threshold with a W-9 on file. */
  | 'ready_for_review'
  /** Under threshold on the spend we can see. */
  | 'below_threshold'
  /**
   * We cannot tell. The only spend figure is an unverified stored aggregate, so
   * neither "owes a 1099" nor "does not" is supportable. Never silently folded
   * into `below_threshold`: that would quietly drop a real obligation.
   */
  | 'unverifiable';

export interface VendorObligationInput {
  id?: string | null;
  name?: string | null;
  category?: string | null;
  w9_status?: string | null;
  /** Persisted integer cents. Unverified without invoice evidence. */
  total_spent?: number | null;
  invoice_count?: number | null;
  is_active?: boolean | null;
}

export interface VendorObligation {
  key: string;
  name: string;
  category: string | null;
  w9: W9Status | 'unknown';
  /** The spend the decision was made on, in USD. */
  spendUsd: number | null;
  /** False when spend came only from the stored aggregate. */
  spendVerified: boolean;
  state: ObligationState;
  /** One plain sentence for the row, addressed to the reader. */
  note: string;
}

export interface ObligationSummary {
  thresholdUsd: number;
  obligations: VendorObligation[];
  /** Counts by state, for a header strip. */
  counts: Record<ObligationState, number>;
  /** True when any figure in the list is an unverified stored aggregate. */
  anyUnverified: boolean;
}

export interface BuildObligationsOptions {
  /** The filing year's threshold. Required: there is no safe default to assume. */
  thresholdUsd?: number;
  /**
   * Invoice-backed spend per vendor id, when the caller has it. A vendor absent
   * from this map has no invoice rows, which is what makes its stored aggregate
   * unverifiable rather than merely stale.
   */
  invoicedSpendUsd?: ReadonlyMap<string, number>;
}

const toUsd = (v: unknown): number => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const validUsd = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  Number(value.toFixed(2)) === value &&
  Number.isSafeInteger(Math.round(value * 100));

const storedCentsToUsd = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value / 100 : null;

const normalizeW9 = (raw: string | null | undefined): W9Status | 'unknown' => {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'received') return 'received';
  if (v === 'requested') return 'requested';
  if (v === 'not_requested') return 'not_requested';
  return 'unknown';
};

const EMPTY_COUNTS: Record<ObligationState, number> = {
  w9_missing: 0,
  w9_awaited: 0,
  ready_for_review: 0,
  below_threshold: 0,
  unverifiable: 0,
};

function decide(
  spendUsd: number | null,
  verified: boolean,
  w9: W9Status | 'unknown',
  thresholdUsd: number,
): { state: ObligationState; note: string } {
  if (spendUsd === null) {
    return {
      state: 'unverifiable',
      note: 'A usable spend total is unavailable. Review the invoice amounts before comparing the threshold.',
    };
  }
  if (spendUsd < thresholdUsd) {
    // Under the line on a figure nobody can support is not the same as under
    // the line. Only a verified figure earns a settled answer.
    if (verified) {
      return {
        state: 'below_threshold',
        note: 'Under the review threshold on loaded paid invoices.',
      };
    }
    return {
      state: 'unverifiable',
      note: 'No invoices back this vendor, so the recorded spend cannot be checked. Review the payment records.',
    };
  }

  if (!verified) {
    return {
      state: 'unverifiable',
      note: 'Recorded spend meets the review threshold but no invoices back it. Review the payment records.',
    };
  }

  if (w9 === 'received') {
    return {
      state: 'ready_for_review',
      note: 'Meets the review threshold with a W-9 on file. Review payment period and filing eligibility.',
    };
  }
  if (w9 === 'requested') {
    return {
      state: 'w9_awaited',
      note: 'Meets the review threshold. The W-9 was requested and has not come back.',
    };
  }
  return {
    state: 'w9_missing',
    note: 'Meets the review threshold with no W-9 on file. Request one for the paperwork review.',
  };
}

export function buildVendorObligations(
  vendors: readonly VendorObligationInput[],
  options: BuildObligationsOptions = {},
): ObligationSummary {
  const thresholdUsd = toUsd(options.thresholdUsd) || DEFAULT_PAPERWORK_REVIEW_THRESHOLD_USD;
  const invoiced = options.invoicedSpendUsd;

  const obligations: VendorObligation[] = [];

  for (const vendor of vendors ?? []) {
    if (!vendor) continue;
    // An inactive vendor can still need paperwork review, so `is_active` does not
    // filter the list. It is carried for the caller to sort on.
    const key = vendor.id || vendor.name || '';
    if (!key) continue;

    const invoicedUsd = vendor.id ? invoiced?.get(vendor.id) : undefined;
    const hasInvoices = Boolean(vendor.id && invoiced?.has(vendor.id));
    const verified = validUsd(invoicedUsd);
    const spendUsd = verified
      ? invoicedUsd
      : hasInvoices
        ? null
        : storedCentsToUsd(vendor.total_spent);

    const w9 = normalizeW9(vendor.w9_status);
    const { state, note } = decide(spendUsd, verified, w9, thresholdUsd);

    obligations.push({
      key,
      name: vendor.name?.trim() || 'Unnamed vendor',
      category: vendor.category?.trim() || null,
      w9,
      spendUsd,
      spendVerified: verified,
      state,
      note,
    });
  }

  // Most urgent first, then by money at stake. A reader opening this has a
  // finite amount of attention and the top of the list should be the vendor
  // whose paperwork is both missing and expensive.
  const RANK: Record<ObligationState, number> = {
    w9_missing: 0,
    w9_awaited: 1,
    unverifiable: 2,
    ready_for_review: 3,
    below_threshold: 4,
  };
  obligations.sort(
    (a, b) =>
      RANK[a.state] - RANK[b.state] ||
      (b.spendUsd ?? 0) - (a.spendUsd ?? 0) ||
      a.name.localeCompare(b.name),
  );

  const counts = { ...EMPTY_COUNTS };
  for (const o of obligations) counts[o.state] += 1;

  return {
    thresholdUsd,
    obligations,
    counts,
    anyUnverified: obligations.some((o) => !o.spendVerified),
  };
}
