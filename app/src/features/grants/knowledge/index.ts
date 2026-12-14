/**
 * @module features/grants/knowledge
 *
 * Client mirror of the Phil Layer 1 BASELINE knowledge (methodology + lexicon).
 *
 * The canonical knowledge lives in the Edge modules under
 * `supabase/functions/_shared/phil/knowledge/`, consumed by the grant_draft
 * skill. The browser cannot import Edge modules, so these are duplicate-on-purpose
 * mirrors for the Answer Studio advisory checklist and requirement chips. The
 * `METHODOLOGY_VERSION` / `LEXICON_VERSION` constants and the term set are kept in
 * sync by `knowledgeVersion.test.ts`.
 */

export {
  METHODOLOGY_VERSION,
  METHODOLOGY_SECTIONS,
  DEFAULT_METHODOLOGY_SECTION,
  methodologyForSection,
  type MethodologySection,
  type MethodologySectionKey,
} from './grantMethodologyClient';

export {
  LEXICON_VERSION,
  GRANT_LEXICON,
  lexiconTermsInText,
  type GrantLexiconTerm,
  type GrantLexiconCategory,
} from './grantLexiconClient';
