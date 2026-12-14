/**
 * Phil knowledge barrel (Edge / Deno runtime).
 *
 * Top barrel for the Layer 1 BASELINE knowledge: the curated grant methodology and
 * the curated grant lexicon, plus their version constants and pure helpers. This is
 * human-curated, versioned, Deno-clean data. It is NOT org data, carries NO RLS,
 * and is NEVER a citation source: it shapes the STRUCTURE and WORDING of a draft
 * only.
 *
 * Consumers (the grant_draft skill) import methodology + lexicon from here. The
 * browser uses a duplicate-on-purpose client mirror under
 * `src/features/grants/knowledge/` because `src/` cannot import Edge modules; a
 * drift test keeps the two version constants and term sets in sync.
 *
 * Deno-clean: explicit `.ts` extensions on relative imports; no node built-ins, no
 * npm imports, no Deno runtime APIs. No `any`. No em dashes.
 */

export {
  METHODOLOGY_VERSION,
  METHODOLOGY_SECTIONS,
  DEFAULT_METHODOLOGY_SECTION,
  methodologyForSection,
  methodologyByKey,
  type MethodologySection,
  type MethodologySectionKey,
} from './grantMethodology.ts';

export {
  LEXICON_VERSION,
  GRANT_LEXICON,
  GRANT_LEXICON_CATEGORIES,
  lookupTerm,
  termsForCategory,
  lexiconTermsInText,
  type GrantLexiconTerm,
  type GrantLexiconCategory,
} from './grantLexicon/index.ts';
