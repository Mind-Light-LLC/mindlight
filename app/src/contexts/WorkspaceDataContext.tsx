import React, { createContext, useContext, useMemo } from 'react';

import { canManageNonprofitOrganizationSettings } from '@lib/nonprofitTeamRoles';

/**
 * The workspace's DATA, read from context instead of drilled through props.
 *
 * WHY THIS IS SEPARATE FROM WorkspaceContext. That one carries who the viewer
 * is and what they may do: permissions, tier, capabilities, allowedTabs. It is
 * read by chrome all over the shell and it changes almost never. The payload
 * here changes on every refetch. Merging them would re-render every permission
 * consumer each time a donation lands, so they stay two providers on purpose.
 *
 * WHY IT EXISTS AT ALL. `DashboardViewManager` routes 18 workspaces through one
 * switch, and the switch is 18 arms wide because every body takes a different
 * prop list: PlatformAdminView takes none, EventsView takes thirteen. A
 * registry cannot replace that switch while that is true, because the registry
 * would have to carry a per-workspace prop adapter, which is the same switch
 * wearing a hat. Bodies read what they need from here, their signatures
 * converge, and the descriptor becomes possible. See
 * `project-workspace-descriptor-program` for the phase order.
 *
 * WHAT BELONGS HERE, AND WHAT DOES NOT. This is the fetched record set plus the
 * one thing every body does with it (refresh). Receipts are not here: a body
 * that writes opens the receipt door itself with `useToast()` (DR-007). Until
 * 2026-09-02 this carried a `showToast` field drilled from the dashboard root,
 * and it was the last producer outside the door. It is NOT the dashboard
 * shell's own state: `navigate`, `setActiveTab`, `selectedEventId`, the lazily
 * imported EventManager module and the photo-upload handler are orchestration
 * that the shell owns and passes down. Keeping that boundary honest is what
 * makes the remaining prop list mean something, rather than turning this into a
 * bag that everything reaches into.
 */

/**
 * A domain row, exactly as loose here as on the props this replaces.
 *
 * `any` rather than `Record<string, any>` on purpose, and the difference is not
 * cosmetic. The bodies destructure these untyped today (implicit `any`), and
 * their CHILDREN are properly typed: `EventSummary`, `AuctionEventLite`,
 * `TeamMember`, `TeamInvitation`. An index-signature type is not assignable to
 * those interfaces, so `Record<string, any>` would force a cast at ~5 call
 * sites and make this phase look like a typing change it is not.
 *
 * Narrowing these to the generated `Database[...]['Row']` types is real work
 * with real value, and it is its own pass: doing it here would bury a behaviour
 * refactor under a typing refactor.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserves the exact looseness of the props being replaced; tightening is a separate pass, see above
type WorkspaceRow = any;

export interface WorkspaceData {
  /** The active organisation row. */
  nonprofit: WorkspaceRow | null;
  /** The signed-in auth user. */
  user: WorkspaceRow | null;
  /** The viewer's profile row (carries `user_type`, capabilities). */
  profile: WorkspaceRow | null;
  team: WorkspaceRow[];
  events: WorkspaceRow[];
  donations: WorkspaceRow[];
  volunteers: WorkspaceRow[];
  invitations: WorkspaceRow[];
  rsvps: WorkspaceRow[];
  tickets: WorkspaceRow[];
  /**
   * Refetch the whole workspace payload.
   *
   * Takes the same options the dashboard's own fetcher does: `background: true`
   * is the realtime / workspace-bus path, which refetches without toggling the
   * global loading flag. Programs already calls it that way, so narrowing this
   * to a bare thunk would silently drop the distinction.
   */
  refresh: (opts?: { background?: boolean }) => void;
  /**
   * Derived: is the viewer org leadership (founder / executive director /
   * admin)? Derived here rather than in each body, because three of them
   * recomputed the same `team.find(...)` chain from the same two inputs.
   */
  isOwner: boolean;
  /**
   * Derived: may the viewer change organisation settings? Same inputs every
   * time (user, profile.user_type, nonprofit.owner_id, team role), and three
   * bodies wanted it, so the view manager no longer computes it and passes it
   * down to each.
   */
  canManageOrganizationSettings: boolean;
}

const WorkspaceDataContext = createContext<WorkspaceData | null>(null);

const LEADERSHIP_ROLES = new Set(['founder', 'executive_director', 'admin']);

/** True when the viewer holds a leadership role on this org's team. */
export function deriveIsOwner(team: WorkspaceRow[], userId: unknown): boolean {
  if (!userId || !Array.isArray(team)) return false;
  const row = team.find((m) => m?.profile_id === userId);
  return typeof row?.role === 'string' ? LEADERSHIP_ROLES.has(row.role) : false;
}

export interface WorkspaceDataProviderProps extends Omit<
  WorkspaceData,
  'isOwner' | 'canManageOrganizationSettings'
> {
  children: React.ReactNode;
}

export function WorkspaceDataProvider({
  children,
  nonprofit,
  user,
  profile,
  team,
  events,
  donations,
  volunteers,
  invitations,
  rsvps,
  tickets,
  refresh,
}: WorkspaceDataProviderProps) {
  const value = useMemo<WorkspaceData>(
    () => ({
      nonprofit,
      user,
      profile,
      team,
      events,
      donations,
      volunteers,
      invitations,
      rsvps,
      tickets,
      refresh,
      isOwner: deriveIsOwner(team, user?.id),
      canManageOrganizationSettings: canManageNonprofitOrganizationSettings({
        userId: user?.id ?? null,
        userType: profile?.user_type ?? null,
        nonprofitOwnerId: nonprofit?.owner_id ?? null,
        teamRole: team?.find?.((m) => m?.profile_id === user?.id)?.role ?? null,
      }),
    }),
    [
      nonprofit,
      user,
      profile,
      team,
      events,
      donations,
      volunteers,
      invitations,
      rsvps,
      tickets,
      refresh,
    ],
  );

  return <WorkspaceDataContext.Provider value={value}>{children}</WorkspaceDataContext.Provider>;
}

/**
 * Read the workspace payload.
 *
 * Throws outside a provider rather than returning empty data: a body that
 * silently renders zero donors because it mounted in the wrong tree is the
 * honest-empty failure this codebase has already shipped twice.
 */
/** Null outside the dashboard provider. The connect drawer ranks from an empty record then. */
export function useWorkspaceDataOptional(): WorkspaceData | null {
  return useContext(WorkspaceDataContext);
}

export function useWorkspaceData(): WorkspaceData {
  const value = useContext(WorkspaceDataContext);
  if (!value) {
    throw new Error('useWorkspaceData must be used inside a WorkspaceDataProvider');
  }
  return value;
}
