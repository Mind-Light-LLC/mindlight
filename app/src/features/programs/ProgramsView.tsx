import React, { lazy } from 'react';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';

// eslint-disable-next-line no-restricted-syntax -- ProgramsCardPage loads under the route Suspense boundary
const ProgramsCardPage = lazy(() => import('./grid/ProgramsCardPage'));

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

const LOADING_FALLBACK = (
  <div role="status" aria-busy="true" aria-label="Loading Programs">
    <span className="sr-only">Loading Programs</span>
  </div>
);

/**
 * Programs workspace entry point. Renders the V8 `ProgramsCardPage` directly and forwards
 * any deep-linked `routeTabId` (`programs:enrolled`, etc.) so the grid opens that card.
 */
const ProgramsView = ({ routeTabId = null }: { routeTabId?: string | null }) => {
  const { nonprofit } = useWorkspaceData();
  if (nonprofit?.id === UNRESOLVED_WORKSPACE_ID) {
    return LOADING_FALLBACK;
  }
  return (
    <React.Suspense fallback={LOADING_FALLBACK}>
      <ProgramsCardPage routeTabId={routeTabId} />
    </React.Suspense>
  );
};

export default ProgramsView;
