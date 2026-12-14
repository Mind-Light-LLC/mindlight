/**
 * Resolve a gift's designation text to the org's OWN fund, and therefore to its
 * restriction and its program.
 *
 * Slice 3 of the mapping plan. Every CRM sends the fund as free text: "Building
 * Fund", "General Operating", "Youth Program - Restricted". Nothing has ever
 * turned that string into `donations.fund_id`, so net-asset class could not be
 * derived from a gift and the restricted / unrestricted split had no input.
 *
 * `nonprofit_funds` already carries `type` (the restriction) AND `program_id`, so
 * one resolution answers two questions at once: is this money restricted, and
 * which program is it for.
 *
 * THE RULE THAT SHAPES THIS: resolve the NAME, once per org, not the gift. An org
 * has a handful of funds and thousands of gifts. Same principle as classifying
 * accounts rather than transactions.
 *
 * WHAT IT REFUSES TO DO: guess. No fuzzy matching, no "closest fund", no
 * defaulting to unrestricted. A wrong fund match silently misstates how much
 * money an organisation is allowed to spend, and it balances, so nothing catches
 * it. Unresolved is recoverable; wrongly resolved is not. Unknown names go to the
 * queue instead.
 *
 * PURE. No I/O. The caller supplies the fund list and the alias map.
 */

export type FundRestriction = 'restricted' | 'unrestricted';

/** One of the org's funds, as the caller maps it out of `nonprofit_funds`. */
export interface OrgFund {
  id: string;
  name: string;
  /** `nonprofit_funds.type`. Anything that is not clearly restricted is treated as unrestricted. */
  type?: string | null;
  programId?: string | null;
}

/** A confirmed alias: this provider string means this fund. One row per name, per org. */
export interface FundAlias {
  /** The exact provider string, e.g. "BLDG-2024". */
  sourceName: string;
  fundId: string;
}

/** A single designation off a gift. */
export interface Designation {
  fund?: string | null;
  amount?: number | null;
}

export interface FundResolution {
  fundId: string | null;
  /** Null when unresolved. NEVER defaulted to unrestricted; that would overstate spendable money. */
  restriction: FundRestriction | null;
  programId: string | null;
  /** Provider strings that matched no fund and no alias. These belong in the queue. */
  unresolved: string[];
  /**
   * The gift spans more than one fund. `fundId` is left null: a split gift is not
   * truthfully described by one fund, and picking the first designation is how a
   * restricted gift gets recorded as spendable.
   */
  isSplit: boolean;
}

/** Case, whitespace and punctuation are noise in a fund name; the words are the signal. */
export function normalizeFundName(raw: string | null | undefined): string {
  return (raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * `unrestricted` CONTAINS `restricted`, so the negative case is checked first.
 * Third time this trap appears in this codebase: the pledge conditionality
 * mapper and the account classifier both hit it.
 */
export function readRestriction(type: string | null | undefined): FundRestriction {
  const t = (type ?? '').toLowerCase();
  if (t.includes('unrestricted')) return 'unrestricted';
  if (t.includes('restricted') || t.includes('temporarily') || t.includes('permanently')) {
    return 'restricted';
  }
  return 'unrestricted';
}

/** The distinct designation names on a gift, in order, blanks dropped. */
export function designationNames(
  fund: string | null | undefined,
  designations: readonly Designation[] | null | undefined,
): string[] {
  const list = (designations ?? []).map((d) => d?.fund ?? '').filter((n) => n.trim().length > 0);
  // Fall back to the flat column only when there is no designation list at all.
  // The flat column holds just the FIRST designation, so preferring it would
  // discard the rest of a split.
  const source = list.length > 0 ? list : [fund ?? ''].filter((n) => n.trim().length > 0);
  return [...new Set(source.map((n) => n.trim()))];
}

export function resolveGiftFund(
  fund: string | null | undefined,
  designations: readonly Designation[] | null | undefined,
  funds: readonly OrgFund[],
  aliases: readonly FundAlias[] = [],
): FundResolution {
  const names = designationNames(fund, designations);

  const byName = new Map<string, OrgFund>();
  for (const f of funds) byName.set(normalizeFundName(f.name), f);

  const byId = new Map<string, OrgFund>();
  for (const f of funds) byId.set(f.id, f);

  const byAlias = new Map<string, OrgFund>();
  for (const a of aliases) {
    const target = byId.get(a.fundId);
    if (target) byAlias.set(normalizeFundName(a.sourceName), target);
  }

  const matched: OrgFund[] = [];
  const unresolved: string[] = [];

  for (const name of names) {
    const key = normalizeFundName(name);
    // An alias is a human's explicit decision, so it outranks a name collision.
    const hit = byAlias.get(key) ?? byName.get(key) ?? null;
    if (hit) matched.push(hit);
    else unresolved.push(name);
  }

  const distinct = [...new Set(matched.map((f) => f.id))];
  const isSplit = distinct.length > 1;

  if (isSplit || distinct.length === 0) {
    return {
      fundId: null,
      restriction: null,
      programId: null,
      unresolved,
      isSplit,
    };
  }

  const only = byId.get(distinct[0])!;
  return {
    fundId: only.id,
    restriction: readRestriction(only.type),
    // A fund can name its program, which resolves attribution in the same hop.
    programId: only.programId ?? null,
    unresolved,
    isSplit: false,
  };
}

/**
 * Every provider string across a batch of gifts that no fund and no alias
 * matched, with how often each appeared. This is the queue: an org resolves the
 * handful of names once rather than tagging every gift.
 */
export function collectUnresolvedNames(
  resolutions: readonly FundResolution[],
): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const r of resolutions) {
    for (const n of r.unresolved) {
      const key = n.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return (
    [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      // Commonest first: resolving that name clears the most gifts.
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  );
}
