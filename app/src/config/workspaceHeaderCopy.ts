/**
 * Workspace header copy: the Fraunces title and the line under it that every
 * workspace renders through `WorkspaceChromeHeader`.
 *
 * Declared once, here, because the heading and the rail pill that opens it are
 * the same promise and they had drifted apart on four of seven workspaces:
 *
 *   RAIL PILL     PAGE HEADING (before)
 *   Finance       Financial management
 *   Giving Map    Public presence
 *   Donors        Your donors
 *   Team          Your team
 *
 * Founder call 2026-08-20: the heading adopts the rail label, and the rail is
 * left alone. `WORKSPACE_NAV_PILLS` is the list the user actually sees (the
 * older `WORKSPACE_NAV_ITEMS` reaches only `LockedView` and the atlas parity
 * gate), so it is the one a title is held to.
 *
 * The subtitles were normalised in the same pass. Each one now names what
 * lives in the workspace and stops: the trailing "for your nonprofit" and "in
 * one workspace" qualifiers said nothing and said it differently every time.
 * The Giving Map line also stopped calling the map the "Discovery Map", a name
 * the rail retired.
 *
 * NO IMPORTS ON PURPOSE. `WORKSPACE_NAV_PILLS` lives behind the `@features/phil`
 * barrel, and a `src/config` module importing a feature barrel is the exact
 * shape of the cycle that blanked production on 2026-08-03 (see the header of
 * `workspaceRegistry.ts`). The two lists are held together by
 * `workspaceHeaderCopy.test.ts`, which fails when a title and its pill label
 * disagree, rather than by an import.
 */

export interface WorkspaceHeaderCopy {
  /** Matches the workspace's `WORKSPACE_NAV_PILLS` label, exactly. */
  title: string;
  /** One line naming what lives here. Sentence case, no em dashes. */
  subtitle: string;
}

/**
 * Every workspace that renders a chrome header. `home` is absent on purpose: it
 * opens with a time-of-day greeting instead of a title row, which is a
 * deliberate difference rather than a gap.
 */
export type WorkspaceHeaderId =
  | 'grants'
  | 'donors'
  | 'discovery-map'
  | 'programs'
  | 'financials'
  | 'events'
  | 'team'
  | 'team-chat'
  | 'verification'
  | 'campaigns';

export const WORKSPACE_HEADER_COPY: Readonly<Record<WorkspaceHeaderId, WorkspaceHeaderCopy>> = {
  grants: {
    title: 'Grants',
    subtitle: "Every grant you're working, from first read to hearing back.",
  },
  donors: {
    title: 'Donors',
    subtitle: 'Relationships, giving history, and stewardship.',
  },
  'discovery-map': {
    title: 'Giving Map',
    subtitle: 'What donors see for your organization on the Giving Map.',
  },
  programs: {
    title: 'Programs',
    subtitle: 'The work you deliver, and its public profile.',
  },
  /** Finances, plural, since the 2026-10-27 reshape (founder answer to question 1). */
  financials: {
    title: 'Finances',
    subtitle: 'Budgets, transactions, and financial health.',
  },
  events: {
    title: 'Events',
    subtitle: 'Invites, ticketing, auctions, and attendance.',
  },
  team: {
    title: 'Team',
    subtitle: 'Roster, roles, volunteers, and org structure.',
  },
  /** Its own workspace since 2026-11-16 (founder direction); it left Team on 2026-10-31. */
  'team-chat': {
    title: 'Team Chat',
    subtitle: 'Channels and direct messages with your team.',
  },
  /**
   * Restored with the tab (founder direction 2026-08-24), renamed 2026-09-07.
   *
   * The route id stays `verification`, so bookmarks and deep links survive; only
   * the words change. The tab was named for two identity checks while the thing
   * it now leads with is 17 evaluated obligations, and a heading has to match
   * the rail pill beside it, so both moved together in one cell.
   */
  verification: {
    title: 'Compliance',
    subtitle: 'Whether you are meeting your obligations, and the evidence behind each answer.',
  },
  /** Back under More in the 2026-10-27 reshape; the heading follows the pill like every other. */
  campaigns: {
    title: 'Campaigns',
    subtitle: 'Fundraising campaigns, from the case for support to the close.',
  },
};
