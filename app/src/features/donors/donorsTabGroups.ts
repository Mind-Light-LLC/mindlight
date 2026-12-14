import {
  Activity,
  BarChart3,
  CalendarClock,
  Heart,
  HeartHandshake,
  Send,
  Sun,
  Users,
  Zap,
} from 'lucide-react';

import { DONORS_ACCENT } from './donorsAccent';

/**
 * The Donors sub-tab model. Only surfaces that complete a real donor job appear
 * in navigation.
 *
 * Lifted out of `DonorsView.tsx` on 2026-09-02 (D1.5b, and the D2.D3 extraction
 * the program named) so the ids can be checked against Phil's navigate catalog
 * without mounting the view: `workspaceRegistry.navigable.test.ts` reads this
 * file to prove every `donors:<subTab>` target is a tab this body renders.
 */
export const DONORS_TAB_GROUPS = [
  {
    id: 'today',
    label: 'Today',
    icon: Sun,
    color: DONORS_ACCENT,
    children: [{ id: 'today', label: 'Today', icon: HeartHandshake }],
  },
  {
    id: 'people',
    label: 'People',
    icon: Users,
    color: DONORS_ACCENT,
    children: [
      { id: 'directory', label: 'Directory', icon: Users },
      { id: 'segments', label: 'Segments', icon: Activity },
      { id: 'commitments', label: 'Commitments', icon: CalendarClock },
    ],
  },
  {
    id: 'outreach',
    label: 'Outreach',
    icon: Heart,
    color: DONORS_ACCENT,
    children: [
      { id: 'outreach', label: 'Outreach', icon: Send },
      { id: 'automations', label: 'Automations', icon: Zap },
    ],
  },
  {
    // Childless group, shaped like Today: retention, lapsed and year-end
    // statements are three views of the same gift history behind one segmented
    // control, so they are one surface rather than three tabs.
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    color: DONORS_ACCENT,
    children: [{ id: 'reports', label: 'Reports', icon: BarChart3 }],
  },
];

/** Every child tab id that maps to a real render branch in DonorsView. */
export const DONORS_KNOWN_TABS: ReadonlySet<string> = new Set(
  DONORS_TAB_GROUPS.flatMap((g) => g.children.map((c) => c.id)),
);

/**
 * Retired sub-tab ids that redirect to their current home (`useWorkspaceSubTabNavModel`
 * `retiredHomes`):
 * - `briefs` -> `directory` (meeting brief folded into the donor profile sheet)
 * - `gifts`, `pledges`, `recurring` -> `commitments` (three views of Commitments)
 * - `mailers`, `activity` -> `outreach` (Drafts, Waiting on approval, Sent in one tab)
 */
export const DONORS_RETIRED_TAB_HOMES: Readonly<Record<string, string>> = {
  briefs: 'directory',
  gifts: 'commitments',
  pledges: 'commitments',
  recurring: 'commitments',
  mailers: 'outreach',
  activity: 'outreach',
};

export const DONORS_RETIRED_HOMES: Readonly<Record<string, string>> = DONORS_RETIRED_TAB_HOMES;

/** The sub-tab Donors opens on when neither the URL nor the caller names one. */
export const DONORS_DEFAULT_TAB = 'today';

/**
 * Donors wrote `?dtab=<subTab>` until 2026-09-02. The shared nav model still
 * reads it so a bookmark from before that day opens the right surface, and
 * deletes it on the first write.
 */
export const DONORS_LEGACY_TAB_PARAM = 'dtab';
