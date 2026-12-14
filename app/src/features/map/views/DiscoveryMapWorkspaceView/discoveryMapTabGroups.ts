/**
 * Sub-nav config for the workspace Giving Map editor.
 *
 * THREE headlining tabs, each its own primary group: **Live Map** (the real 3D globe
 * carrying this org's own locations and events), **Public Profile** (the composer:
 * which blocks the profile is built from, in what order, beside a live preview) and
 * **Media Library** (the org's photos and films, shelved by the door they came through).
 *
 * `GroupedTabNav` renders a second row only for a group with more than one child, so
 * a group whose single child is itself reads as one headline tab with nothing under
 * it. That is the shape here, and it is why the old "Overview" wrapper is gone: it
 * was a category label over a category of one.
 *
 * **Appearance was removed as a tab on 2026-08-05, founder direction.** The controls
 * are not deleted: `AppearanceSection` now sits inside the Public Profile composer,
 * which is where it belongs, since appearance is how the composed profile looks.
 *
 * Programs and Campaigns were removed from this nav on 2026-08-05, founder direction:
 * a program or a campaign is created in its own workspace, not from the public-presence
 * editor. They are reachable here as composer BLOCKS instead, with a per-record switch
 * each. The `ProgramsEditor` and `CampaignsEditor` subtabs were deleted 2026-09-01
 * (cell D0.3) once nothing rendered them; their record types live in
 * `editorRecordTypes.ts`.
 *
 * Retired ids (`discovery-map`, `programs`, `campaigns`) are NOT part of
 * `DiscoveryMapSubTab` any more. A saved `?tab=` deep link or a stored preference that
 * still carries one arrives as a plain string and `clampActiveSubTab` (via
 * `useWorkspaceSubTabNavModel`) resolves it to the first visible tab, Live Map, so
 * the workspace never sits on a tab that no longer renders. That clamp is asserted
 * in `discoveryMapTabGroups.test.ts`.
 */
import { Globe, Images, Map } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** Giving Map accent -- matches DASHBOARD_TAB_ACCENTS['discovery-map']. */
const DISCOVERY_MAP_ACCENT = '#0ea5e9';

export type DiscoveryMapSubTab = 'live-map' | 'public-profile' | 'media-library';

/** The subtab the Giving Map tab opens on. */
export const DISCOVERY_MAP_DEFAULT_SUBTAB: DiscoveryMapSubTab = 'live-map';

interface TabGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  children: Array<{ id: DiscoveryMapSubTab; label: string; icon: LucideIcon }>;
}

/**
 * Grouped shape consumed by `useWorkspaceSubTabNavModel`. One group per headline tab,
 * each carrying itself as its only child so no second row renders beneath it.
 */
export const DISCOVERY_MAP_TAB_GROUPS: TabGroup[] = [
  {
    id: 'live-map',
    label: 'Live Map',
    icon: Map,
    color: DISCOVERY_MAP_ACCENT,
    children: [{ id: 'live-map', label: 'Live Map', icon: Map }],
  },
  {
    id: 'public-profile',
    label: 'Public Profile',
    icon: Globe,
    color: DISCOVERY_MAP_ACCENT,
    children: [{ id: 'public-profile', label: 'Public Profile', icon: Globe }],
  },
  /*
   * Media Library, added 2026-08-26. A headline tab rather than a section of
   * the Public Profile composer, because most of what an organization has
   * pictures of never reaches the public profile at all: the team shot for a
   * grant application, the receipt photo, the raw footage. Filing all of it
   * under "public profile" would be a lie about where it goes.
   */
  {
    id: 'media-library',
    label: 'Media Library',
    icon: Images,
    color: DISCOVERY_MAP_ACCENT,
    children: [{ id: 'media-library', label: 'Media Library', icon: Images }],
  },
];
