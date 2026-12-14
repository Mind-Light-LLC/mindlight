/**
 * Canonical records the connectors map into, plus strict-clean coercion helpers.
 *
 * Every provider mapper (hubspot, mailchimp, blackbaud, neoncrm, kindful, ...)
 * takes one raw provider object and returns one of these shapes. Mapping is pure
 * and unit-tested against sample payloads, independent of transport/OAuth, which
 * is why the mapping layer can be verified before an adapter is wired live.
 *
 * Field set mirrors CANONICAL_SCHEMA_SPEC in _shared/connectorGovernance.ts.
 */

export interface CanonicalConstituent {
  external_id: string;
  entity_type: 'person' | 'organization';
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;
  phone?: string;
  org_name?: string;
  address_line1?: string;
  address_city?: string;
  address_state?: string;
  address_zip?: string;
  notes_summary?: string;
  tags?: string[];
  source_updated_at?: string;
  /**
   * The provider's record exactly as it arrived, before any mapping.
   *
   * Held so a mapper improved later can re-derive an org's history instead of
   * re-asking a provider we may no longer be connected to. That is the whole
   * reason it is the FULL record and not a diff of unmapped keys: a future
   * mapper often wants to reinterpret a field this one already read (we take
   * `Fund.Name` today and may want `Fund.Id` tomorrow), and a diff cannot
   * answer that.
   *
   * Matters far more in adoption than in sync. While the provider stays
   * authoritative a partial mapping costs a thinner screen. Once an org has
   * migrated onto us and cancelled the source, whatever the mapper did not
   * understand is gone, so the only honest time to capture this is at sync.
   */
  source_record?: Record<string, unknown>;
}

/**
 * One designation on a gift: the fund, campaign, or appeal a portion of it was
 * given to. A gift split across a restricted program fund and general operating
 * carries two of these, and which one "wins" is not a detail: it decides whether
 * the money is reported as donor-restricted.
 */
export interface GiftDesignation {
  fund?: string;
  campaign?: string;
  appeal?: string;
  amount?: number;
}

export interface CanonicalGift {
  external_id: string;
  amount: number;
  currency?: string;
  status?: string;
  campaign?: string;
  appeal?: string;
  fund?: string;
  payment_method?: string;
  deductible_amount?: number;
  deposited_amount?: number;
  received_date?: string;
  source_updated_at?: string;
  recurring_series_id?: string;
  gift_type?: string;
  /**
   * EVERY designation on the gift, not just the first. The top-level
   * fund/campaign/appeal above stay populated from the first designation so
   * existing consumers keep working, but a split gift is only truthfully
   * described by this list.
   */
  designations?: GiftDesignation[];
  /** True when the gift is spread across more than one designation. */
  is_split?: boolean;
  /** Foreign key back to the constituent in the provider's own id space. */
  constituent_external_id?: string;
  /**
   * The provider's record exactly as it arrived, before any mapping.
   *
   * Held so a mapper improved later can re-derive an org's history instead of
   * re-asking a provider we may no longer be connected to. That is the whole
   * reason it is the FULL record and not a diff of unmapped keys: a future
   * mapper often wants to reinterpret a field this one already read (we take
   * `Fund.Name` today and may want `Fund.Id` tomorrow), and a diff cannot
   * answer that.
   *
   * Matters far more in adoption than in sync. While the provider stays
   * authoritative a partial mapping costs a thinner screen. Once an org has
   * migrated onto us and cancelled the source, whatever the mapper did not
   * understand is gone, so the only honest time to capture this is at sync.
   */
  source_record?: Record<string, unknown>;
}

// ── coercion helpers (strict-clean over unknown) ──────────────────────────

export function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/**
 * A provider payload captured verbatim for `source_record`.
 *
 * Capped because a payload is provider-controlled and one pathological record
 * must not be able to bloat a row past what Postgres will take. Over the cap we
 * store the reason rather than a truncation, because half a JSON document reads
 * as data and is not.
 */
const SOURCE_RECORD_MAX_BYTES = 128 * 1024;

export function sourceRecord(v: unknown): Record<string, unknown> | undefined {
  const r = rec(v);
  if (Object.keys(r).length === 0) return undefined;
  let size: number;
  try {
    size = JSON.stringify(r).length;
  } catch {
    return { _capture_skipped: 'unserializable' };
  }
  if (size > SOURCE_RECORD_MAX_BYTES) {
    return { _capture_skipped: 'oversize', _bytes: size };
  }
  return r;
}

export function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

export function id(v: unknown): string {
  const s = str(v);
  return s ?? '';
}

/** Money to a number. Accepts numbers, numeric strings, and "$1,200.50". */
export function money(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Cents to dollars (providers like Kindful report amount_in_cents). */
export function cents(v: unknown): number {
  return Math.round(money(v)) / 100;
}

/**
 * Normalize a provider's designation array.
 *
 * Handles the two shapes seen across these CRMs: nested objects carrying a name
 * (Bloomerang's `{ Fund: { Name }, Amount }`) and flat name fields
 * (`{ fund_name, amount }`). Anything with no fund, campaign, or appeal at all
 * is dropped, since a designation that designates nothing is noise.
 */
export function designationList(v: unknown): GiftDesignation[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: GiftDesignation[] = [];
  for (const raw of v) {
    const d = rec(raw);
    const designation: GiftDesignation = {
      fund: str(rec(d.Fund).Name) ?? str(d.fund_name) ?? str(d.fund),
      campaign: str(rec(d.Campaign).Name) ?? str(d.campaign_name) ?? str(d.campaign),
      appeal: str(rec(d.Appeal).Name) ?? str(d.appeal_name) ?? str(d.appeal),
      amount:
        d.Amount !== undefined || d.amount !== undefined ? money(d.Amount ?? d.amount) : undefined,
    };
    if (designation.fund || designation.campaign || designation.appeal) out.push(designation);
  }
  return out.length ? out : undefined;
}

export function tagList(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const t of v) {
    if (typeof t === 'string') {
      const s = t.trim();
      if (s) out.push(s);
    } else {
      const name = str(rec(t).name) ?? str(rec(t).tag);
      if (name) out.push(name);
    }
  }
  return out.length ? out : undefined;
}
