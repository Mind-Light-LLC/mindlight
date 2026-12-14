import {
  LayoutDashboard,
  Radio,
  Route,
  Send,
  Sparkles,
  SquareKanban,
  UserPlus,
  Users,
} from 'lucide-react';

import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { isOutboundApprovalEnabled } from '@features/outbound';
import { isFieldReportReviewEnabled } from '@features/field-reports';

export const TEAM_ACCENT = DASHBOARD_TAB_ACCENTS?.['team'] ?? 'var(--team-accent, #6366f1)';

/**
 * The Team sub-tab model. Lifted out of `TeamView.tsx` on 2026-09-02 (D1.5b)
 * so the ids can be checked against Phil's navigate catalog without mounting
 * the view: `workspaceRegistry.navigable.test.ts` reads this file to prove
 * every `team:<subTab>` target is a tab this body renders.
 *
 * Team chat is retired from the Team workspace (D-2026-10-31a): Team is strictly
 * the organization's identity, admin role assignment, volunteer and donor access
 * layer, and approval routing surface. Staffing (`directory`) leads, followed by
 * Volunteers and Approvals.
 *
 * Chat now lives in its own workspace, Team Chat (`?tab=team-chat`, Dishant,
 * 2026-11-16): `TeamChatView` renders it and the rail carries its own pill
 * under More. The shell re-homes `team:chat` and `team:conversations` there
 * (`normalizeDashboardTab`) before Team ever sees them.
 */
const BASE_TEAM_TAB_GROUPS = [
  {
    id: 'people',
    label: 'Staffing',
    icon: Users,
    color: TEAM_ACCENT,
    children: [{ id: 'directory', label: 'Staff', icon: Users }],
  },
  {
    /**
     * The standalone volunteers workspace folded in here on 2026-08-12
     * (founder direction): one people-place instead of two rail icons.
     * Value Calculator folded into the Overview value line (Sticky 54) and
     * Staffing > Volunteers folded into Volunteers > People (Sticky 55).
     */
    id: 'volunteering',
    label: 'Volunteers',
    icon: UserPlus,
    color: 'var(--ml-accent-volunteers, #7c3aed)',
    children: [
      { id: 'vol-overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'vol-people', label: 'People', icon: Users },
      { id: 'vol-opportunities', label: 'Opportunities', icon: Sparkles },
    ],
  },
];

/**
 * Approvals: Field reports, Routing and Board. Outbound approvals folded into
 * the Board's Waiting for approval column (Board 53), so `outbound` leaves the
 * sub-tab row and redirects to `board` via `RETIRED_TEAM_TAB_HOMES`.
 */
const approvalsGroup = () => ({
  id: 'approvals',
  label: 'Approvals',
  icon: Send,
  color: 'var(--ml-color-accent-gold)',
  children: [
    ...(isFieldReportReviewEnabled()
      ? [{ id: 'field-reports', label: 'Field reports', icon: Radio }]
      : []),
    { id: 'routing', label: 'Routing', icon: Route },
    { id: 'board', label: 'Board', icon: SquareKanban },
  ],
});

export const TEAM_TAB_GROUPS =
  isOutboundApprovalEnabled() || isFieldReportReviewEnabled()
    ? [...BASE_TEAM_TAB_GROUPS, approvalsGroup()]
    : BASE_TEAM_TAB_GROUPS;

/** Retired Team sub-tabs mapped to the sub-tab that absorbed them. */
export const RETIRED_TEAM_TAB_HOMES: Readonly<Record<string, string>> = {
  chat: 'directory',
  conversations: 'directory',
  outbound: 'board',
  phil: 'directory',
  volunteers: 'vol-people',
  'vol-value': 'vol-overview',
};

/** The sub-tab Team opens on: Staffing (`directory`) leads the role and access surface. */
export const TEAM_DEFAULT_TAB = 'directory';
