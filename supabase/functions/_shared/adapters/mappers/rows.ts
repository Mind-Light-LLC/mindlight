/**
 * Shared canonical -> DB row projections for the CRM/marketing adapters.
 *
 * The mappers (crmMappers.ts) turn a provider payload into a canonical shape; these
 * pure helpers turn a canonical shape into the exact crm_contacts / donations row
 * we upsert. Kept provider-agnostic (the provider is passed as `source`) so every
 * adapter writes identical columns and a new adapter is just "map -> project ->
 * upsert". Pure and unit-tested (tests/adapter-rows.test.ts).
 *
 * The fidelity rule these projections enforce, carried over from the intake
 * side (NCM) where the holding pen is literally named `unmapped`: fidelity may
 * be partial, loss may not be silent. A mapper is allowed to understand a dozen
 * of a vendor's fields. It is not allowed to discard the rest at this boundary.
 * Whatever the map does not place, every unmapped field, still reaches the
 * row's `raw_data` verbatim via `source_record`, so a mapper improved later can
 * re-derive an org's history without re-asking a provider it may no longer be
 * connected to. `unmapped` is the holding pen, not a reporting surface.
 * Asserted in tests/connector-source-record.test.ts and
 * tests/connector-passthrough.test.ts; prose cannot fail a build.
 */
import type { CanonicalConstituent, CanonicalGift } from './canonical.ts';
import { realEmail } from '../../importIdentity.ts';

export interface RowContext {
  nonprofitId: string;
  connectorId: string;
  runId: string;
  /** ISO timestamp stamped on the row; passed in so the projection stays pure. */
  now: string;
}

/** donations.status is CHECK-constrained; every provider status must land in this set. */
export type DonationStatus = 'pending' | 'completed' | 'refunded' | 'failed';

/** Per-donor lifetime rollup the donor list reads off crm_contacts. */
export interface GiftAggregate {
  total: number;
  count: number;
  firstDate: string | null;
  lastDate: string | null;
}

/** Denormalized donor identity stamped onto a donation row (reports read this). */
export interface DonorRef {
  name: string | null;
  email: string | null;
}

/** Best display name for a constituent: "First Last", else org name, else Unknown. */
export function constituentName(c: CanonicalConstituent): string {
  const full = [c.first_name, c.last_name].filter(Boolean).join(' ').trim();
  return full || c.org_name || c.name || 'Unknown';
}

/** Index constituents by their provider external id so gifts can resolve their donor. */
export function donorLookup(
  constituents: CanonicalConstituent[],
): Map<string, CanonicalConstituent> {
  return new Map(constituents.map((c) => [c.external_id, c]));
}

/** The DonorRef for a gift, resolved against the constituent lookup (or null). */
export function donorRefForGift(
  g: CanonicalGift,
  donors: Map<string, CanonicalConstituent>,
): DonorRef | undefined {
  const c = g.constituent_external_id ? donors.get(g.constituent_external_id) : undefined;
  return c ? { name: constituentName(c), email: c.email ?? null } : undefined;
}

/**
 * Roll gifts up per donor (keyed by the gift's constituent_external_id) so the
 * donor list can show total given, gift count, and first/last gift date on the
 * contact row. Gifts with no constituent link are skipped (they still land in
 * donations, just unattributed). Dates compare lexically, which is correct for
 * ISO / YYYY-MM-DD strings.
 */
export function aggregateGifts(gifts: CanonicalGift[]): Map<string, GiftAggregate> {
  const byDonor = new Map<string, GiftAggregate>();
  for (const g of gifts) {
    const key = g.constituent_external_id;
    if (!key) continue;
    const a = byDonor.get(key) ?? { total: 0, count: 0, firstDate: null, lastDate: null };
    a.total += Number.isFinite(g.amount) ? g.amount : 0;
    a.count += 1;
    const d = g.received_date || null;
    if (d) {
      if (!a.firstDate || d < a.firstDate) a.firstDate = d;
      if (!a.lastDate || d > a.lastDate) a.lastDate = d;
    }
    byDonor.set(key, a);
  }
  return byDonor;
}

/**
 * Canonical constituent -> crm_contacts row. Pass the donor's gift rollup so the
 * contact carries total_given / gift_count / first_gift_date / last_gift_date,
 * which the donor list surfaces directly.
 *
 * A constituent with no email gets a null email, never an invented one (T262).
 * The person is found again by the provider id in `raw_data.external_id`, so a
 * caller writes these rows through `planContactRowWrites` / `writeContactRows`
 * in `_shared/importIdentity.ts` rather than an upsert keyed on email, which a
 * null never matches.
 */
export function constituentRow(
  c: CanonicalConstituent,
  ctx: RowContext,
  source: string,
  agg?: GiftAggregate,
): Record<string, unknown> {
  const email = realEmail(c.email);
  return {
    nonprofit_id: ctx.nonprofitId,
    connector_id: ctx.connectorId,
    entity_type: c.entity_type,
    donor_type: c.entity_type === 'organization' ? 'organization' : 'individual',
    first_name: c.first_name ?? null,
    last_name: c.last_name ?? null,
    email,
    phone: c.phone ?? null,
    org_name: c.org_name ?? null,
    address_line1: c.address_line1 ?? null,
    address_city: c.address_city ?? null,
    address_state: c.address_state ?? null,
    address_zip: c.address_zip ?? null,
    tags: c.tags ?? [],
    total_given: agg?.total ?? 0,
    gift_count: agg?.count ?? 0,
    first_gift_date: agg?.firstDate ?? null,
    last_gift_date: agg?.lastDate ?? null,
    source_updated_at: c.source_updated_at ?? null,
    mapping_version: 'canonical-v1',
    last_sync_run_id: ctx.runId,
    // The provider payload verbatim, alongside the ids. Whatever this mapper
    // could not place is still here, so a better mapper can re-derive it later
    // rather than the data being lost at the boundary.
    raw_data: { source, external_id: c.external_id, source_record: c.source_record ?? null },
    updated_at: ctx.now,
  };
}

/**
 * Canonical gift -> donations row (status already normalized to the CHECK set).
 * Pass the linked donor so donor_name / donor_email are denormalized onto the
 * row; the dashboard and reports read those for the unique-donor and revenue rollups.
 */
export function giftRow(
  g: CanonicalGift,
  ctx: RowContext,
  source: string,
  status: DonationStatus,
  donor?: DonorRef,
  crmContactId?: string | null,
): Record<string, unknown> {
  return {
    nonprofit_id: ctx.nonprofitId,
    connector_id: ctx.connectorId,
    external_id: g.external_id,
    crm_contact_id: crmContactId ?? null,
    amount: g.amount,
    status,
    donor_name: donor?.name ?? null,
    donor_email: donor?.email ?? null,
    campaign: g.campaign ?? null,
    fund: g.fund ?? null,
    appeal: g.appeal ?? null,
    received_date: g.received_date ?? null,
    gift_type: g.gift_type ?? null,
    deductible_amount: g.deductible_amount ?? null,
    deposited_amount: g.deposited_amount ?? null,
    source,
    integration_source: source,
    source_updated_at: g.source_updated_at ?? null,
    mapping_version: 'canonical-v1',
    last_sync_run_id: ctx.runId,
    raw_data: {
      source,
      constituent_external_id: g.constituent_external_id ?? null,
      provider_status: g.status ?? null,
      // A split gift is not truthfully described by the flat fund column above,
      // which holds only the first designation. Keeping the full list means the
      // restricted / unrestricted split can be corrected later without a
      // resync, rather than the other designations being lost at the boundary.
      designations: g.designations ?? null,
      is_split: g.is_split ?? false,
      // Same reason as the designations above, generalized: the whole payload,
      // so a field nobody has written a mapping for yet survives the trip.
      source_record: g.source_record ?? null,
    },
  };
}

/**
 * Normalize a provider's free-form gift/transaction status onto the donations
 * CHECK set. Won/succeeded/active/paid -> completed; refunded -> refunded;
 * failed/declined/void -> failed; anything open -> pending. Absent status defaults
 * to completed for gift-style records (a recorded gift is money received), which
 * callers can override by passing `defaultStatus`.
 */
export function normalizeDonationStatus(
  raw: string | undefined,
  defaultStatus: DonationStatus = 'completed',
): DonationStatus {
  const s = (raw || '').toLowerCase();
  if (!s) return defaultStatus;
  if (s.includes('refund')) return 'refunded';
  if (
    s.includes('fail') ||
    s.includes('declin') ||
    s.includes('void') ||
    s.includes('cancel') ||
    s.includes('error')
  ) {
    return 'failed';
  }
  if (
    s.includes('succeed') ||
    s.includes('success') ||
    s.includes('complete') ||
    s.includes('paid') ||
    s.includes('active') ||
    s.includes('won') ||
    s.includes('settl')
  ) {
    return 'completed';
  }
  if (s.includes('pend') || s.includes('defer') || s.includes('open') || s.includes('process')) {
    return 'pending';
  }
  return defaultStatus;
}
