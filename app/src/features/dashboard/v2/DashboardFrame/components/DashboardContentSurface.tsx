import React from 'react';

/**
 * The page inset every NON full-bleed tab gets (Donors, Finance, Verification).
 * Exported so a full-bleed tab that wants to line its header up with its siblings
 * references the same numbers instead of guessing at them: Grants sat at a 1rem
 * inset while Donors sat at 3.6rem, so their headers never agreed.
 */
export const DASHBOARD_PAGE_INSET = '3.6rem 2.4rem 6rem';

/**
 * Tabs that own their full layout and paint the scene themselves (no surface
 * padding): the Today briefing, Grants, the Phil canvas, and Team.
 */
const FULL_BLEED_TABS = new Set([
  'home',
  'overview',
  'trail',
  'about',
  'impact',
  'grants',
  'phil',
  'team',
]);

/**
 * Scene surface: every workspace tab now paints on the ambient scene (dark
 * gold-black in the evening, warm paper in the morning) rather than a light
 * plate. `data-scene-native` flips the whole `--ml-color-*` / `--ml-glass-*`
 * token set for the subtree, so the token-driven tab views redesign by cascade
 * and match the Home "Today" palette exactly. Full-bleed tabs manage their own
 * padding; the rest get a comfortable page inset with room for the Phil island.
 */
/**
 * A scoped program workspace and the Team card page paint edge to edge, and
 * neither owns a scroller. The shell scrolls them. Padding stays off so they
 * do not sit in a second frame. Phil still scrolls inside itself.
 */
function isFullBleed(activeTab: string): boolean {
  if (activeTab.startsWith('programs:workspace:')) return true;
  return FULL_BLEED_TABS.has(activeTab.split(':')[0]);
}

function scrollsInShell(activeTab: string): boolean {
  if (activeTab.startsWith('programs:workspace:')) return true;
  return activeTab.split(':')[0] === 'team';
}

interface DashboardContentSurfaceProps {
  activeTab: string;
  nonprofitId?: string | null;
  children: React.ReactNode;
}

const DashboardContentSurface = ({ activeTab, children }: DashboardContentSurfaceProps) => {
  const tab = String(activeTab);
  const fullBleed = isFullBleed(tab);
  const overflowY = fullBleed && !scrollsInShell(tab) ? 'hidden' : 'auto';

  return (
    <div
      data-scene-native="true"
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        // minWidth: 0 is what lets the rail NARROW this column instead of
        // pushing it off screen. A flex item defaults to min-width: auto, so
        // without this it refuses to shrink below its content's intrinsic width
        // and the overflow: hidden above simply clips whatever no longer fits.
        minWidth: 0,
        position: 'relative',
        overflow: 'hidden',
        background: 'transparent',
      }}
    >
      <div
        key={activeTab}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflowY,
          padding: fullBleed ? 0 : DASHBOARD_PAGE_INSET,
        }}
      >
        {children}
      </div>
    </div>
  );
};

export default DashboardContentSurface;
