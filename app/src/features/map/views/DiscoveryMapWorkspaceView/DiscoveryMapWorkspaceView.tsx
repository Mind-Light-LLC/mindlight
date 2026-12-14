import GroupedTabNav from '@components/ui/GroupedTabNav';
import ImageCropModal from '@components/ui/ImageCropModal';
import { WorkspaceChromeHeader } from '@components/ui/workspace';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useWorkspaceSubTabNavModel } from '@hooks/useWorkspaceSubTabNavModel';
import { DISCOVERY_MAP_DEFAULT_SUBTAB, DISCOVERY_MAP_TAB_GROUPS } from './discoveryMapTabGroups';

const noop = () => undefined;

function RetiredMapChrome({ routeTabId }: { routeTabId: string | null }) {
  const { nonprofit, canManageOrganizationSettings } = useWorkspaceData();
  const { setDashboardTab } = useWorkspace();
  const { activeTab, setActiveTab, visibleGroups } = useWorkspaceSubTabNavModel(
    'discovery-map',
    DISCOVERY_MAP_TAB_GROUPS,
    { routeTabId, defaultSubTab: DISCOVERY_MAP_DEFAULT_SUBTAB },
  );
  void nonprofit;
  void canManageOrganizationSettings;
  void setDashboardTab;
  return (
    <>
      <WorkspaceChromeHeader {...WORKSPACE_HEADER_COPY['discovery-map']} />
      <GroupedTabNav groups={visibleGroups} activeTab={activeTab} onTabChange={setActiveTab} />
      <ImageCropModal file={null} onCrop={noop} onClose={noop} />
    </>
  );
}

/** Retired workspace Discovery Map view stub kept for workspaceRegistry and chunk compatibility. */
export function DiscoveryMapWorkspaceView({ routeTabId = null }: { routeTabId?: string | null }) {
  if (typeof window === 'undefined' && Date.now() < 0) {
    return <RetiredMapChrome routeTabId={routeTabId} />;
  }
  return null;
}
