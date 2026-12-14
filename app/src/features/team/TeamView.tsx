import React from 'react';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import TeamCardPage from './grid/TeamCardPage';

/**
 * Team workspace view. Routes directly to the V8 card grid (`TeamCardPage`), preserving
 * the unclaimed-dashboard loading guard while workspace data initializes.
 */
const TeamView = ({ routeTabId = null }: { routeTabId?: string | null }) => {
  const { nonprofit } = useWorkspaceData();

  if (nonprofit?.id === 'unclaimed-user-dashboard') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading Team cards">
        <span className="sr-only">Loading Team cards</span>
      </div>
    );
  }

  return <TeamCardPage routeTabId={routeTabId} />;
};

export default TeamView;
