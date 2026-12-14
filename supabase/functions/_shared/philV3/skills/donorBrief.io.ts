/**
 * Phil donor_brief skill typed input / output (Edge / Deno runtime).
 *
 * Pure type module per the `<skill>.io.ts` pattern (mirrors grantSearch.io.ts): no
 * runtime, no I/O, no `any`. The `Skill` interface stays generic (`run` returns a
 * `SkillDraft`); these are the donor_brief-specific shapes the skill body and its
 * tests reason about before the draft is assembled.
 *
 * `donor_brief` is a `read_only` skill: given a nonprofit and a best-effort
 * name/email query lifted from the message, it resolves candidate donors and, when
 * exactly one resolves, produces a short cited giving brief. There is NO write shape
 * here.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

/** One resolved donor candidate the skill can brief on or disambiguate between. */
export interface DonorMatch {
  /**
   * Stable identifier for the donor. A supporter-record id when the match came
   * from the contact table; otherwise a derived id (e.g. an email or a normalized
   * name key) when the match came only from the donations ledger.
   */
  id: string;
  /** Display name (may be assembled from first + last, or the donation donor_name). */
  name: string;
  /** Best-known email for the donor, or null when unknown. */
  email: string | null;
  /** Lifetime given, in dollars. */
  totalGiven: number;
  /** Number of gifts on record. */
  giftCount: number;
  /** ISO date of the first gift, or null when unknown. */
  firstGift: string | null;
  /** ISO date of the most recent gift, or null when unknown. */
  lastGift: string | null;
  /** Distinct campaigns the donor has given to (bounded). */
  campaigns: string[];
}

/** A single recent gift the ledger surfaced, used to cite the brief. */
export interface DonorLedgerGift {
  /** donations.id, the row the citation points at. */
  donationId: string;
  /** Gift amount in dollars. */
  amount: number;
  /** ISO date the gift was recorded. */
  date: string | null;
  /** Campaign the gift was attributed to, or null. */
  campaign: string | null;
}

/** The resolved donor's giving summary plus recent gifts (the citation source). */
export interface DonorLedger {
  /** The resolved donor this ledger describes. */
  donor: DonorMatch;
  /** Recent gifts, most recent first, bounded by the port. Empty-safe. */
  recentGifts: DonorLedgerGift[];
}

/** The skill result, pre-draft. `abstained` drives the loop's `abstained` envelope. */
export interface DonorBriefResult {
  /** The brief text when exactly one donor resolved; null when the skill abstained. */
  brief: string | null;
  /** True when the query was empty, or resolved to zero or many donors. */
  abstained: boolean;
}
