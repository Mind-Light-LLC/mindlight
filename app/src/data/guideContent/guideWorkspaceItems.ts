import { workspaceAccent } from '@styles/palette';

/**
 * The spine the Guide's use-case gallery is organized by: the workspace items a
 * user actually sees in the rail, in rail order, each carrying its real in-app
 * accent.
 *
 * Two rules make this honest rather than decorative:
 *
 *   1. Labels and order mirror `WORKSPACE_NAV_PILLS`
 *      (`src/features/phil/shell/navigation.ts`), filtered to the pills that are
 *      not `hidden`. `guideWorkspaceItems.test.ts` reads the real pill list and
 *      fails when the two drift, so the docs page can never advertise a tab
 *      nobody can open. The mirror exists instead of an import because the pill
 *      list lives behind the Phil feature barrel, and the marketing Guide should
 *      not pull that graph into its bundle to render a heading.
 *
 *   2. Accents come from `workspaceAccent` (`src/styles/palette.ts`), never from
 *      a hex typed here, so a tab recoloured in the product recolours here too.
 *
 * Two groups are deliberately NOT rail pills, and are named so a reader can tell:
 * `everywhere` collects the capabilities that are not owned by any one tab, and
 * `arriving` collects the ones whose home tab is still config-hidden. Putting a
 * config-hidden tab in the rail order would be exactly the claim rule 1 exists
 * to prevent.
 */
export type GuideWorkspaceItemId =
  | 'home'
  | 'grants'
  | 'donors'
  | 'discovery-map'
  | 'programs'
  | 'financials'
  | 'events'
  | 'team'
  | 'everywhere'
  | 'arriving';

export interface GuideWorkspaceItem {
  id: GuideWorkspaceItemId;
  /** Rail label, mirrored from `WORKSPACE_NAV_PILLS`. */
  label: string;
  /** In-app accent for the tab, from `workspaceAccent`. */
  accent: string;
  /** One line naming what the tab holds, in the reader's language. */
  blurb: string;
  /** False for the two synthetic groups, which are not rail pills. */
  isRailPill: boolean;
}

export const GUIDE_WORKSPACE_ITEMS: readonly GuideWorkspaceItem[] = [
  {
    id: 'home',
    label: 'Home',
    accent: workspaceAccent.home,
    blurb: 'Where the day starts: what needs you, what moved, and Phil in reach of all of it.',
    isRailPill: true,
  },
  {
    id: 'grants',
    label: 'Grants',
    accent: workspaceAccent.grants,
    blurb: 'The pipeline, from a NOFO you just downloaded through post-award reporting.',
    isRailPill: true,
  },
  {
    id: 'donors',
    label: 'Donors',
    accent: workspaceAccent.donors,
    blurb: 'Every giver, their history, and where each one sits in the funnel.',
    isRailPill: true,
  },
  {
    id: 'discovery-map',
    label: 'Giving Map',
    accent: workspaceAccent.map,
    blurb: 'Your public presence, and how a donor finds organizations like yours.',
    isRailPill: true,
  },
  {
    id: 'programs',
    label: 'Programs',
    accent: workspaceAccent.programs,
    blurb: 'What you actually run: budgets, milestones, outcomes, and who they reached.',
    isRailPill: true,
  },
  {
    id: 'financials',
    label: 'Finance',
    accent: workspaceAccent.financials,
    blurb: 'The money view that sits beside your books rather than replacing them.',
    isRailPill: true,
  },
  {
    id: 'events',
    label: 'Events',
    accent: workspaceAccent.events,
    blurb: 'Galas, drives, and volunteer days, with the plan and the guest list in one place.',
    isRailPill: true,
  },
  {
    id: 'team',
    label: 'Team',
    accent: workspaceAccent.team,
    blurb: 'Who is on the workspace, what their role lets them reach, and what you owe them.',
    isRailPill: true,
  },
  {
    id: 'everywhere',
    label: 'Across the workspace',
    accent: workspaceAccent.phil,
    blurb: 'Not owned by one tab. These hold wherever you are working.',
    isRailPill: false,
  },
  {
    id: 'arriving',
    label: 'Arriving next',
    accent: workspaceAccent.campaigns,
    blurb: 'Built, and waiting on the tab that houses it to open. Named here so the wait is visible.',
    isRailPill: false,
  },
];

const BY_ID = new Map(GUIDE_WORKSPACE_ITEMS.map((item) => [item.id, item]));

/** The `everywhere` group is the fallback: an unrecognized id is never dropped. */
export function guideWorkspaceItem(id: string): GuideWorkspaceItem {
  return BY_ID.get(id as GuideWorkspaceItemId) ?? BY_ID.get('everywhere')!;
}
