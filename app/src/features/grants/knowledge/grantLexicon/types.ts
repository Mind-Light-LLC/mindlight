/**
 * Client mirror: grant lexicon term types (browser / Vite runtime).
 *
 * Mirrors `supabase/functions/_shared/phil/knowledge/grantLexicon/types.ts`.
 * Static knowledge, not data access. No `any`, no em dashes.
 */

/** The category a lexicon term belongs to. */
export type GrantLexiconCategory = 'budget' | 'structure' | 'compliance';

/** One curated lexicon term (mirrors the Edge shape). */
export interface GrantLexiconTerm {
  key: string;
  term: string;
  definition: string;
  canonicalPhrasing: string;
  category: GrantLexiconCategory;
  aliases: string[];
}
