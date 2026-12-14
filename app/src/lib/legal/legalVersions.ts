/**
 * The version strings recorded against a person's acceptance in
 * `public.legal_assents`.
 *
 * These are dates, not semver, because they must match the "Last Updated" line a
 * reader actually saw at the top of each document. `LegalPage` renders the
 * bodies from `@data/legalContent` and `@data/legal/privacyPolicy`; when you
 * change either document's Last Updated line, change the matching constant here
 * in the same commit. A recorded acceptance is only evidence if the version it
 * names can be resolved back to the exact text.
 *
 * Terms of Service reads "Last Updated: December 3, 2026" (D-2026-12-03a: Plus
 * $50/mo and Pro $250/mo flat organization pricing), superseding the November 10,
 * 2026 Terms refresh covering workspace governance, AWS + Supabase US cloud
 * hosting, Photon verified iMessage routing, Every.org + Stripe Connect donation
 * rails, MCP agent staging, and honest team-chat encryption and SOC 2
 * disclosures. Text Messages remains "Last Updated: November 10, 2026".
 *
 * The Privacy Policy and Platform Disclaimers read November 11, 2026: the policy
 * now says Phil's chat runs on Mind Light's own model, names Exa, Together AI,
 * xAI and Resend, and both drop the retired host, which no code calls.
 */
export const LEGAL_TERMS_VERSION = '2026-12-03';
export const LEGAL_PRIVACY_VERSION = '2026-11-11';

/** Route that renders the Terms body. */
export const TERMS_ROUTE = '/terms';

/**
 * Route that renders the Privacy Policy body.
 *
 * NOT `/privacy`. That path renders `PrivacyStandardsPage`, a marketing page
 * about the company's privacy posture, and the policy itself lives at
 * `/privacy-policy` (see `src/app/routes/legalEventsMarketingRoutes.tsx`). The
 * signup footer linked the words "Privacy Policy" to `/privacy` for as long as
 * both routes have existed, so a person following the link never reached the
 * document they were being told they had agreed to.
 */
export const PRIVACY_POLICY_ROUTE = '/privacy-policy';

export type LegalDocument = 'terms' | 'privacy';

/** The version currently in force for a given document. */
export function currentLegalVersion(document: LegalDocument): string {
  return document === 'terms' ? LEGAL_TERMS_VERSION : LEGAL_PRIVACY_VERSION;
}
