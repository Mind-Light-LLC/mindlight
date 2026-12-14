/**
 * Campaigns workspace entry: mounts `CampaignsCardPage` directly with the workspace's
 * access prompt and unclaimed-org loading guard. `CAMPAIGN_TAB_GROUPS` stays exported
 * for the Programs workspace navigation contract until Wave 3.
 */
import React from 'react';
import { Rocket } from 'lucide-react';
import ModuleAccessPrompt from '@components/ui/ModuleAccessPrompt';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';

const CampaignsCardPage = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- keep the card page chunk split off the entry
    import('./grid/CampaignsCardPage'),
);

export const CAMPAIGN_TAB_GROUPS = [
  {
    id: 'campaigns',
    label: 'Campaigns',
    icon: Rocket,
    color: 'var(--ml-color-text-primary, #2563EB)',
    children: [{ id: 'overview', label: 'Overview', icon: Rocket }],
  },
];

type CampaignsViewProps = {
  setActiveTab?: (tabId: string) => void;
  embeddedSubsection?: string | null;
  routeTabId?: string | null;
};

const renderAccessPrompt = () => (
  <ModuleAccessPrompt
    module="Campaigns"
    tagline="Run pledges, prospect tracking, and your case for support from one workspace."
    source="campaigns_demo"
  />
);

const CampaignsView = ({
  setActiveTab,
  embeddedSubsection = null,
  routeTabId = null,
}: CampaignsViewProps) => {
  const { nonprofit } = useWorkspaceData();
  const { showPremiumModuleExplainer } = useWorkspace();

  if (showPremiumModuleExplainer) return renderAccessPrompt();
  if (nonprofit?.id === 'unclaimed-user-dashboard') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading Campaigns">
        <span className="sr-only">Loading Campaigns</span>
      </div>
    );
  }

  const effectiveTabId =
    typeof embeddedSubsection === 'string' && embeddedSubsection !== ''
      ? `campaigns:${embeddedSubsection}`
      : routeTabId;

  return (
    <React.Suspense fallback={null}>
      <CampaignsCardPage setActiveTab={setActiveTab} routeTabId={effectiveTabId} />
    </React.Suspense>
  );
};

export default CampaignsView;
