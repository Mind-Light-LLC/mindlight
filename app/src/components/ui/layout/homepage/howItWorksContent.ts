/**
 * Copy module for the homepage how-it-works tabs. Pure data so the
 * claim-integrity tests can assert against the exact strings.
 *
 * Claim anchors (verified at spec time):
 * - 0% platform fee is donation-scoped only (pricing page + stripe-api: no
 *   `application_fee_amount` on donation charges; event tickets DO carry a fee,
 *   so the claim is never widened past donations).
 * - "Donations turn on ... after free verification" is the founder-ratified
 *   operating posture (how the platform operates today), not a claim about a
 *   code-enforced gate.
 * - The funder workspace is in development; its tab carries a visible chip.
 */
export interface HowItWorksPersona {
  id: 'donor' | 'nonprofit' | 'funder';
  tabLabel: string;
  status?: 'in_development';
  steps: ReadonlyArray<{ title: string; body: string }>;
}

export const HOW_IT_WORKS_PERSONAS: readonly HowItWorksPersona[] = [
  {
    id: 'donor',
    tabLabel: 'For donors',
    steps: [
      { title: 'Discover', body: 'Explore real nonprofits on the map.' },
      {
        title: 'Give directly',
        body: "0% platform fee on donations. Your gift goes to the nonprofit's own Stripe account.",
      },
      {
        title: 'Follow',
        body: 'Keep the organizations you support in one place and read their verified record.',
      },
    ],
  },
  {
    id: 'nonprofit',
    tabLabel: 'For nonprofits',
    steps: [
      {
        title: 'Claim your organization',
        body: 'Find your organization in the directory and claim it.',
      },
      {
        title: 'Import your website',
        body: 'Your existing site builds your profile in minutes.',
      },
      {
        title: 'Verify, free',
        body: 'Donations turn on for your organization after free verification.',
      },
    ],
  },
  {
    id: 'funder',
    tabLabel: 'For funders',
    status: 'in_development',
    steps: [
      { title: 'Follow organizations', body: 'Track the organizations you fund.' },
      {
        title: 'Read the verified record',
        body: 'The same record donors see, built for diligence.',
      },
      {
        title: 'Diligence without decks',
        body: 'The funder workspace is in development.',
      },
    ],
  },
] as const;
