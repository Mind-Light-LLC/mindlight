import { Suspense, lazy } from 'react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { PhilView } from '@features/phil';
import { useWorkspace } from '@contexts/WorkspaceContext';

const PhilPage = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- the page and its ledger and turn-log reads load only when someone opens the Phil page, never with the island conversation
  import('./PhilPage').then((page) => ({ default: page.PhilPage })),
);

/**
 * The `phil` tab's body. When `phil.manage_page` (D-2026-10-06a) is enabled on
 * the viewer/organization, every `phil` route renders the v8 `PhilPage` so the
 * legacy full-page conversation never intercepts workspace handoffs. Without the
 * capability, it keeps `PhilView` so dark workspaces are unchanged.
 */
export function PhilTabBody({ routeTabId }: { routeTabId?: string }) {
  const { philManagePage } = useWorkspace() as { philManagePage?: boolean };
  if (philManagePage !== true) return <PhilView />;
  return (
    <Suspense
      fallback={<SurfaceState state="loading" shape="body" label="Loading the Phil page" />}
    >
      <PhilPage routeTabId={routeTabId} />
    </Suspense>
  );
}
