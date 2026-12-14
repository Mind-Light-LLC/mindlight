/**
 * Phil grant lexicon barrel (Edge / Deno runtime).
 *
 * Assembles the per-category curated term lists into one typed glossary and
 * exports the version constant plus the pure lookup helpers the grant_draft skill
 * uses to teach Phil the canonical phrasing of standard grant terms.
 *
 * The lexicon is split into category files (budget / structure / compliance) so
 * no single file exceeds the modularity cap; this barrel is the single import
 * point. This is BASELINE Layer 1 knowledge: human-curated, versioned, Deno-clean
 * data, NOT org data, no RLS, and NEVER a citation source (it shapes wording only).
 *
 * Deno-clean: explicit `.ts` extensions on relative imports; no node built-ins, no
 * npm imports, no Deno runtime APIs. No `any`. No em dashes.
 */

import type { GrantLexiconCategory, GrantLexiconTerm } from './types.ts';
import { GRANT_LEXICON_CATEGORIES } from './types.ts';
import { BUDGET_TERMS } from './budgetTerms.ts';
import { STRUCTURE_TERMS } from './structureTerms.ts';
import { COMPLIANCE_TERMS } from './complianceTerms.ts';

export type { GrantLexiconCategory, GrantLexiconTerm } from './types.ts';
export { GRANT_LEXICON_CATEGORIES } from './types.ts';

/**
 * Semantic version of the curated lexicon. Bump on any term add, edit, or removal
 * so the client mirror drift test catches an out-of-sync copy. The client mirror
 * (`src/features/grants/knowledge/grantLexiconClient.ts`) must export the same
 * value.
 */
export const LEXICON_VERSION = '1.0.0';

/** The merged, ordered curated glossary (budget, then structure, then compliance). */
export const GRANT_LEXICON: readonly GrantLexiconTerm[] = [
  ...BUDGET_TERMS,
  ...STRUCTURE_TERMS,
  ...COMPLIANCE_TERMS,
];

/** Return the curated terms in one category. Pure; never throws. */
export function termsForCategory(category: GrantLexiconCategory): readonly GrantLexiconTerm[] {
  return GRANT_LEXICON.filter((t) => t.category === category);
}

/**
 * Look up the single best-matching term for a fragment of text. Matches a term by
 * its key, its display term, or any alias (case-insensitive, longest match wins so
 * a more specific term beats a generic one). Returns null when nothing matches.
 * Pure; never throws.
 */
export function lookupTerm(text: string): GrantLexiconTerm | null {
  const hay = text.toLowerCase();
  if (hay.trim().length === 0) return null;
  let best: GrantLexiconTerm | null = null;
  let bestLen = 0;
  for (const term of GRANT_LEXICON) {
    for (const needle of candidateNeedles(term)) {
      if (needle.length > bestLen && hay.includes(needle)) {
        best = term;
        bestLen = needle.length;
      }
    }
  }
  return best;
}

/** Every term in the lexicon whose key / term / alias appears in the text. Pure. */
export function lexiconTermsInText(text: string): readonly GrantLexiconTerm[] {
  const hay = text.toLowerCase();
  if (hay.trim().length === 0) return [];
  return GRANT_LEXICON.filter((term) =>
    candidateNeedles(term).some((needle) => hay.includes(needle)),
  );
}

/** The lower-cased strings a term can be matched on: its term, its key words, and aliases. */
function candidateNeedles(term: GrantLexiconTerm): readonly string[] {
  return [term.term.toLowerCase(), term.key.split('-').join(' '), ...term.aliases];
}
