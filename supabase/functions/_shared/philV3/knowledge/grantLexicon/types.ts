/**
 * Phil grant lexicon term types (Edge / Deno runtime).
 *
 * The shared type surface for the curated, general grant-writing lexicon. This is
 * Layer 1 BASELINE knowledge: human-curated, versioned, Deno-clean data. It is NOT
 * org data, carries NO RLS, and is NEVER a citation source. The lexicon shapes the
 * WORDING of a draft (it teaches Phil the canonical phrasing of standard grant
 * terms); it can never satisfy a citation.
 *
 * Deno-clean: plain TypeScript types only. No node built-ins, no npm imports, no
 * Deno runtime APIs. No `any`. No em dashes.
 */

/** The category a lexicon term belongs to. The lexicon is split by category file. */
export type GrantLexiconCategory = 'budget' | 'structure' | 'compliance';

/** The closed set of lexicon categories, for runtime iteration and validation. */
export const GRANT_LEXICON_CATEGORIES: readonly GrantLexiconCategory[] = [
  'budget',
  'structure',
  'compliance',
] as const;

/**
 * One curated lexicon term. Every field is required and non-empty by contract
 * (the Deno test asserts no field is blank), so a term always carries a usable
 * definition and a canonical phrasing the draft can adopt.
 */
export interface GrantLexiconTerm {
  /** The stable lookup key, lower-case kebab (for example `indirect-cost-rate`). Unique across categories. */
  key: string;
  /** The human-facing term as a reviewer expects to read it (for example `Indirect cost rate`). */
  term: string;
  /** A plain-language definition a nonprofit can act on. One or two sentences. */
  definition: string;
  /** The canonical, standard phrasing a strong application uses for this concept. */
  canonicalPhrasing: string;
  /** The category this term belongs to. */
  category: GrantLexiconCategory;
  /** Common alternate spellings or synonyms a draft or NOFO may use, lower-cased. */
  aliases: readonly string[];
}
