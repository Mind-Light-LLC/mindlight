/**
 * The shared transform registry.
 *
 * A spec may not carry an inline function. It names a transform here, and the
 * validator rejects a name that does not resolve.
 *
 * ── Why a registry rather than a lambda in the spec ──────────────────────────
 *
 * There are eleven mapper modules today for thirteen connectors. Left alone,
 * ninety-nine connectors means ninety-nine places where "split a full name" was
 * written slightly differently, and a defect in one of them is invisible in the
 * other ninety-eight. Naming forces the second author to find the first one's
 * work, and it makes every transform testable exactly once.
 *
 * A transform is deliberately narrow: one source value in, one canonical value
 * out, no I/O, no clock, no vendor knowledge. Anything wider belongs in the
 * transport runtime or in the adapter, not here.
 */

/** One source value to one canonical value. Pure by contract. */
export type Transform = (value: unknown, record: Record<string, unknown>) => unknown;

const str = (v: unknown): string | null => {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
};

// ── Money ────────────────────────────────────────────────────────────────────
//
// THE CANONICAL UNIT FOR MONEY IS DECIMAL MAJOR UNITS: dollars, not cents.
// That is what `public.donations.amount` stores (read on production
// 2026-09-30: numeric(10,2), 211 rows from 25.00 to 5000.00, none with a fractional
// cent), what every hand-written mapper in `adapters/mappers/` keeps through
// `money()`, and what the file-import `money` transform in `canonical/` keeps.
// A vendor sends one of two units, and each has exactly one transform:
//
//   major units ("1,250.00", 1250.5)   parseAmount
//   integer minor units (125050)       minorUnitsToMajor
//
// Until T296 these specs said the opposite ("canonical amounts are minor
// units") and declared `parseAmountCents`, so a spec-driven sync would have
// written every gift a hundred times too large, while Stripe and Kindful mapped
// their minor units straight through and would have done the same from the
// other side. `tests/connector-amount-units.test.ts` pins every spec to one of
// the two transforms above and to parity with its hand-written mapper.

/** Rounded to the cent, which is all `donations.amount` holds. Never negative zero. */
function roundToCent(n: number): number {
  const rounded = Math.round(n * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Money a vendor sends in MAJOR units, as canonical dollars.
 *
 * Vendors are inconsistent in a way that silently corrupts totals: some send
 * `"1,250.00"`, some `1250`, some `"$1,250.00"`, and an accounting-style export
 * writes a refund as `"(45.00)"`, which read as positive inflates revenue with
 * nothing downstream looking wrong. Returns null rather than guessing on
 * anything it cannot read, including a string with two decimal points.
 */
const parseAmount: Transform = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? roundToCent(value) : null;
  const raw = str(value);
  if (raw === null) return null;
  const parenthesised = /^\(.*\)$/.test(raw);
  const cleaned = raw.replace(/[^0-9.\-]/g, '');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return roundToCent(parenthesised ? -Math.abs(n) : n);
};

/**
 * Money a vendor sends in integer MINOR units (Stripe's `amount`, Kindful's
 * `amount_in_cents`), as canonical dollars.
 *
 * Divides by 100 exactly as the live Stripe recorder does
 * (`stripe/paymentHelpers.ts` `amountInDollars`) and rounds the minor value to a
 * whole unit first exactly as the mapper helper `cents()` does, so the spec path
 * and the hand-written path agree to the cent. A string is accepted only as a
 * plain numeral: `"$25.00"` is a major-unit display string, and reading it as
 * minor units is the hundredfold error this transform exists to end, so it is
 * null rather than 0.25.
 *
 * Assumes a two-decimal currency, as both of those paths do. A zero-decimal
 * currency such as JPY needs the currency-aware `stripe/stripeChargeAmount.ts`,
 * which a one-value transform cannot be.
 */
const minorUnitsToMajor: Transform = (value) => {
  let minor = Number.NaN;
  if (typeof value === 'number') minor = value;
  else if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    minor = Number(value.trim());
  }
  if (!Number.isFinite(minor)) return null;
  return roundToCent(Math.round(minor) / 100);
};

/**
 * Major units to integer MINOR units (a hundredfold). NOT the canonical unit.
 *
 * No spec may declare this for a canonical money field, and
 * `tests/connector-amount-units.test.ts` fails any that does. It stays in the
 * registry only because documents in the repo still cite it by name: three
 * connector briefs under `docs/engineering/connector-briefs/` (donorbox,
 * virtuous, zeffy) and the T296 ledger entry. Those briefs predate the unit
 * decision and should name `parseAmount` instead; once they do, delete this.
 */
const parseAmountCents: Transform = (value) => {
  const raw = str(value);
  if (raw === null) return null;
  const cleaned = raw.replace(/[^0-9.\-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
};

/** Join first and last into the single `name` canonical field. */
const joinName: Transform = (_value, record) => {
  const first = str(record.first_name) ?? str(record.firstName);
  const last = str(record.last_name) ?? str(record.lastName);
  const joined = [first, last].filter(Boolean).join(' ');
  return joined || null;
};

/**
 * An ISO-8601 timestamp, or null.
 *
 * Never substitutes "now" for an unparseable value. A row whose
 * `source_updated_at` silently became the sync time reads as fresh forever,
 * which defeats the freshness envelope the read contract depends on.
 */
const isoTimestamp: Transform = (value) => {
  const raw = str(value);
  if (raw === null) return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

/** Lowercased, trimmed email, or null. Does not validate deliverability. */
const normalizeEmail: Transform = (value) => {
  const raw = str(value);
  if (raw === null) return null;
  const lower = raw.toLowerCase();
  return lower.includes('@') ? lower : null;
};

/** A vendor's list-ish value as a string array. Accepts array, or delimited string. */
const toStringArray: Transform = (value) => {
  if (Array.isArray(value)) {
    return value.map((v) => str(v)).filter((v): v is string => v !== null);
  }
  const raw = str(value);
  if (raw === null) return [];
  return raw
    .split(/[;,|]/)
    .map((s) => s.trim())
    .filter(Boolean);
};

/**
 * Prefer a human-readable campaign title or code over a raw numeric `campaign_id`.
 * When `value` is already a non-numeric label or slug, it is kept as-is; when
 * `value` is absent or purely numeric, falls back to `giving_space` or `appeal`
 * if present on the source record before returning the numeric id.
 */
const campaignLabel: Transform = (value, record) => {
  const primary = str(value);
  if (primary !== null && !/^\d+$/.test(primary)) return primary;

  const gs = record.giving_space;
  const gsObj =
    gs && typeof gs === 'object' && !Array.isArray(gs) ? (gs as Record<string, unknown>) : null;
  const fallback = str(gsObj?.title) ?? str(gsObj?.name) ?? str(gs) ?? str(record.appeal);
  if (fallback !== null && !/^\d+$/.test(fallback)) return fallback;
  return primary;
};

export const TRANSFORMS: Readonly<Record<string, Transform>> = Object.freeze({
  parseAmount,
  minorUnitsToMajor,
  parseAmountCents,
  joinName,
  isoTimestamp,
  normalizeEmail,
  toStringArray,
  campaignLabel,
});

export const TRANSFORM_NAMES: readonly string[] = Object.freeze(Object.keys(TRANSFORMS));

/** Resolve a transform by name, or null when the name is unknown. */
export function transformByName(name: string): Transform | null {
  return Object.hasOwn(TRANSFORMS, name) ? TRANSFORMS[name] : null;
}
