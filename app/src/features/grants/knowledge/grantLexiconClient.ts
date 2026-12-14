/**
 * Client mirror of the Phil grant lexicon (browser / Vite runtime).
 *
 * The canonical lexicon lives in the Edge directory
 * `supabase/functions/_shared/phil/knowledge/grantLexicon/`, which the
 * grant_draft skill consumes. The app build cannot import that module, so this is
 * a DUPLICATE-ON-PURPOSE mirror in app-idiomatic TypeScript for the Answer Studio
 * requirement chips. The term DATA is split into category files under
 * `grantLexicon/` (mirroring the Edge directory) so no single file exceeds the
 * modularity cap; this module assembles them and holds the version + helpers.
 *
 * `LEXICON_VERSION` here MUST equal the Edge constant, and the merged term set
 * here must match the Edge term count and keys; the drift test
 * `knowledgeVersion.test.ts` reads the Edge module text and asserts both, so the
 * two cannot silently diverge. This is static knowledge, NOT data access. No
 * `any`, no em dashes.
 */

import type { GrantLexiconTerm } from './grantLexicon/types';
import { BUDGET_TERMS } from './grantLexicon/budgetTerms';
import { STRUCTURE_TERMS } from './grantLexicon/structureTerms';
import { COMPLIANCE_TERMS } from './grantLexicon/complianceTerms';

export type { GrantLexiconCategory, GrantLexiconTerm } from './grantLexicon/types';

/** Semantic version of the curated lexicon. Must equal the Edge LEXICON_VERSION. */
export const LEXICON_VERSION = '1.0.0';

/**
 * The merged, ordered curated glossary (budget, then structure, then compliance).
 * Mirrors the Edge GRANT_LEXICON exactly; the drift test asserts the keys match.
 */
export const GRANT_LEXICON: GrantLexiconTerm[] = [
  ...BUDGET_TERMS,
  ...STRUCTURE_TERMS,
  ...COMPLIANCE_TERMS,
];

/** Every term whose key / term / alias appears in the text. Pure. */
export function lexiconTermsInText(text: string): GrantLexiconTerm[] {
  const hay = text.toLowerCase();
  if (hay.trim().length === 0) return [];
  return GRANT_LEXICON.filter((term) =>
    candidateNeedles(term).some((needle) => hay.includes(needle)),
  );
}

/** The lower-cased strings a term can be matched on: its term, its key words, and aliases. */
function candidateNeedles(term: GrantLexiconTerm): string[] {
  return [term.term.toLowerCase(), term.key.split('-').join(' '), ...term.aliases];
}
