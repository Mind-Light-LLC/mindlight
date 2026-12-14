/**
 * Per-window purpose copy for Phil's empty state: one line of what Phil does in
 * the hosting window, plus a muted detail line.
 *
 * This replaced the capability-card wall (2026-08-11): the cards duplicated the
 * composer's slash-skill menu, and window awareness belongs in one honest
 * sentence plus the turn context the dock already sends the Edge (pageContext),
 * not in a grid of sample prompts. Split from `navigation.ts` so the copy map
 * does not push the routing module over the modularity cap.
 */

/** One line of what Phil does in a hosting window: the empty state's whole copy. */
export interface PhilWindowPurpose {
  /** Serif heading, an invitation phrased for this window. */
  heading: string;
  /** Muted subline naming the work Phil actually does here. */
  detail: string;
}

const PHIL_WINDOW_PURPOSE: Record<string, PhilWindowPurpose> = {
  home: {
    heading: 'What should I take off your plate?',
    detail:
      'I work from your records across grants, donors, finances, programs, and events, and I cite what I use.',
  },
  grants: {
    heading: 'Ask me about your grants.',
    detail:
      'I search open opportunities, check eligibility, draft proposals, and keep your pipeline and deadlines straight.',
  },
  financials: {
    heading: 'Ask me about your finances.',
    detail:
      'Money in, money out, runway, and board-ready summaries, each figure cited to your records.',
  },
  donors: {
    heading: 'Ask me about your donors.',
    detail: 'Gifts, relationships, and stewardship drafts, grounded in your giving records.',
  },
  programs: {
    heading: 'Ask me about your programs.',
    detail: 'Design a program, track outcomes, or summarize impact from your own records.',
  },
  events: {
    heading: 'Ask me about your events.',
    detail: 'Plan an event, track RSVPs, and follow ticket revenue in one place.',
  },
  campaigns: {
    heading: 'Ask me about your campaigns.',
    detail: 'Plan a campaign, draft outreach, and track progress toward goals.',
  },
  team: {
    heading: 'Ask me about your team.',
    detail: 'Roles, coverage, and coordination, read from your workspace.',
  },
  'discovery-map': {
    heading: 'Ask me about your public presence.',
    detail: 'How your profile appears on the Giving Map and who is nearby.',
  },
};

/** Generic purpose copy for the dedicated Phil tab and any un-hosted mount. */
export const PHIL_PURPOSE_FALLBACK: PhilWindowPurpose = {
  heading: 'What should I take off your plate?',
  detail:
    'I answer from your workspace records and cite what I use. Drafts are prepared for your approval, never sent.',
};

/** Resolve a tab id to Phil's purpose copy for that window. */
export const philPurposeForTab = (tabId: string | null | undefined): PhilWindowPurpose =>
  (tabId && PHIL_WINDOW_PURPOSE[tabId]) || PHIL_PURPOSE_FALLBACK;
