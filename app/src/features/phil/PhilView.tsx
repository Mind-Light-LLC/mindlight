import type { ReactNode } from 'react';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { PhilViewContent } from './PhilViewContent';

/**
 * Thin wrapper over {@link PhilViewContent}. The chat-surface state provider
 * (`PhilStateProvider`) is hoisted to `NonprofitDashboardV2` so the live thread
 * is shared between the Phil tab and the workspace chat-dock embeds (one
 * transcript, no fork).
 *
 * ── 2026-08-04: workspace data comes from context ───────────────────────────
 *
 * Context-as-default, props-as-override, because Phil has FOUR live mount
 * sites (the Phil tab, the island dock in SceneChrome, the island dock in
 * Today, and the program-workspace Phil tab) and they did not agree.
 *
 * THIS CHANGES PHIL'S GROUNDING IN THE DOCKS, deliberately. `donations`,
 * `events`, `volunteers` and `team` feed `useAccountSensor`, and the docks
 * passed none of them, so the defaults made them `[]`. The same thread was
 * therefore grounded when you typed into the tab and blind when you typed into
 * the dock, which is incoherent for one transcript. They now read the same
 * workspace payload wherever they mount. Every mount site is inside
 * `WorkspaceDataProvider` (it wraps `DashboardFrame`), so the hook cannot throw
 * on any of them.
 *
 * Props still win when passed, so a future host that genuinely needs a scoped
 * or empty sensor can say so explicitly rather than by omission.
 */
const PhilView = ({
  nonprofit: nonprofitProp,
  user: userProp,
  donations: donationsProp,
  events: eventsProp,
  volunteers: volunteersProp,
  team: teamProp,
  suppressSurfaceHeaderChrome = false,
  programWorkspaceProgramId = null,
  surfaceAccentHex = null,
  composerTopAccessory = null,
}: {
  nonprofit?: { id?: string; name?: string | null } | null;
  user?: { id?: string } | null;
  donations?: unknown[];
  events?: unknown[];
  volunteers?: unknown[];
  team?: Array<Record<string, unknown>>;
  suppressSurfaceHeaderChrome?: boolean;
  programWorkspaceProgramId?: string | null;
  /** Hosting window's nav accent; tints the surface wash (null = brand gold). */
  surfaceAccentHex?: string | null;
  /** Rendered directly above the composer (e.g. the dock's autonomy control). */
  composerTopAccessory?: ReactNode;
}) => {
  const workspace = useWorkspaceData();

  return (
    <PhilViewContent
      nonprofit={nonprofitProp ?? workspace.nonprofit}
      user={userProp ?? workspace.user}
      donations={donationsProp ?? workspace.donations}
      events={eventsProp ?? workspace.events}
      volunteers={volunteersProp ?? workspace.volunteers}
      team={teamProp ?? workspace.team}
      suppressSurfaceHeaderChrome={suppressSurfaceHeaderChrome}
      programWorkspaceProgramId={programWorkspaceProgramId}
      surfaceAccentHex={surfaceAccentHex}
      composerTopAccessory={composerTopAccessory}
    />
  );
};

export default PhilView;
