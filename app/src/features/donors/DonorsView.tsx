import React, { Suspense, lazy, useState } from 'react';
import { dispatchDashboardSettingsNavigation } from '@lib/dashboardNavigation';
import { DonorImporter } from '@features/overview';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import ModuleAccessPrompt from '@components/ui/ModuleAccessPrompt';

const DonorsCardPage = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load the V8 Donors card grid
  import('./grid/DonorsCardPage').then((m) => ({ default: m.DonorsCardPage })),
);

interface IntelligenceViewProps {
  /** `name` is read by Reports and Year-end statements. */
  nonprofit?: { id?: string; name?: string } | null;
  initialTab?: string;
  /**
   * Raw donation rows, forwarded verbatim. Context-as-default, props-as-override so
   * embedded mounts (such as Financials receipts) keep their scoped donation rows.
   */
  donations?: unknown[];
  onRefresh?: () => void;
  setDashboardTab?: (tab: string) => void;
  routeTabId?: string | null;
}

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

const IntelligenceView = (props: IntelligenceViewProps) => {
  const workspace = useWorkspaceData();
  const { showPremiumModuleExplainer } = useWorkspace();
  const [showImporter, setShowImporter] = useState(false);

  const nonprofit = props.nonprofit ?? workspace.nonprofit;
  const donations = props.donations ?? workspace.donations;
  const onRefresh = props.onRefresh ?? workspace.refresh;
  const nonprofitId = nonprofit?.id;
  const isPrimaryMount = props.donations === undefined;

  React.useEffect(() => {
    if (!isPrimaryMount) return;
    // eslint-disable-next-line no-restricted-syntax -- warm the Donors card page chunk while identity resolves on reload
    void import('./grid/DonorsCardPage');
  }, [isPrimaryMount]);

  if (showPremiumModuleExplainer) {
    return (
      <ModuleAccessPrompt
        module="Donor Management"
        tagline="Track donor relationships, giving history, and outreach in one workspace."
        source="donors_demo"
      />
    );
  }

  if (!nonprofitId || nonprofitId === UNRESOLVED_WORKSPACE_ID) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading Donors cards">
        <span className="sr-only">Loading Donors cards</span>
      </div>
    );
  }

  const navigateToIntegrations = () => {
    setShowImporter(false);
    if (props.setDashboardTab) props.setDashboardTab('settings:integrations');
    else dispatchDashboardSettingsNavigation('integrations', 'Connect a CRM');
  };

  return (
    <>
      <Suspense
        fallback={
          <div role="status" aria-busy="true" aria-label="Loading Donors cards">
            <span className="sr-only">Loading Donors cards</span>
          </div>
        }
      >
        <DonorsCardPage
          nonprofitId={nonprofitId}
          orgName={nonprofit?.name}
          donations={donations}
          onImportGiving={() => setShowImporter(true)}
          onRefresh={onRefresh}
        />
      </Suspense>
      <DonorImporter
        isOpen={showImporter}
        onClose={() => setShowImporter(false)}
        nonprofitId={nonprofitId}
        onTotalImported={onRefresh}
        onNavigateToIntegrations={navigateToIntegrations}
      />
    </>
  );
};

export default IntelligenceView;
