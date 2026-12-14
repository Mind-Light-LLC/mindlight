/**
 * Home as one page of cards (grid/README.md), mounted unconditionally by `HomeView`:
 * unified v8 header, lit-orb greeting brief built by code from the record, then
 * the grid. `HomeView` is already lazy-loaded at the workspace route boundary, so
 * `HomeCardsBody` imports directly and mounts `HomePageDataProvider` on frame 1.
 */
import { Suspense } from 'react';
import HomeCardsBody from './HomeCardsBody';
import type { HomeShell } from './homeShell';
import styles from './homeCardPage.module.css';

export interface HomeCardPageProps extends HomeShell {
  nonprofitId: string;
  /** The viewer's team role, as `useWorkspace().userRole` names it. Decides card visibility. */
  viewerRole: string | null;
  /** The dashboard tab id the router sent, `home` or `home:<card>`. */
  routeTabId: string | null | undefined;
  firstName: string;
  formattedDate: string;
  /** Pins the clock in tests and previews. */
  now?: Date;
  /** Per-org dark flag (`useWorkspace().expandedStencilV8Enabled`) for in-place expanded stencils. */
  expandedStencil?: boolean;
}

export function HomeCardPage(props: HomeCardPageProps) {
  return (
    <div className={styles.page} data-testid="home-card-page">
      <Suspense
        fallback={
          <div role="status" aria-busy="true" aria-label="Loading Home cards">
            <span className="sr-only">Loading Home cards</span>
          </div>
        }
      >
        <HomeCardsBody {...props} />
      </Suspense>
    </div>
  );
}
