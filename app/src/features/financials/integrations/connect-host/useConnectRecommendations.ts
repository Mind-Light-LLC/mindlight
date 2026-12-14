import { useMemo } from 'react';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { recommendationReasons } from './connectToolsV8Data';
import { connectSignalsFromWorkspace } from './rankConnectors';

/** Rank from the workspace record already in memory. Empty outside the dashboard. */
export function useConnectRecommendations(connected: ReadonlySet<string>) {
  const workspace = useWorkspaceDataOptional();
  const signals = useMemo(
    () =>
      connectSignalsFromWorkspace(workspace?.nonprofit, {
        giftCount: workspace ? workspace.donations.length : undefined,
        volunteerCount: workspace ? workspace.volunteers.length : undefined,
      }),
    [workspace],
  );
  const reasons = useMemo(() => recommendationReasons(signals, connected), [connected, signals]);
  return { signals, reasons };
}
