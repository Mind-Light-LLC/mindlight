import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@components/ui/Toast';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';

import { SettingsBackButton } from './components/settingsUi';
import { isOrgSettingsAdminOnlyPanel, ORG_SETTINGS_ADMIN_ONLY_MESSAGE } from './orgSettingsPanels';
import { SettingsLayout, SETTINGS_THEME as T } from './shell';
import {
  SETTINGS_NAV_GROUPS,
  defaultSettingsPanelForStakeholder,
  getSettingsNavGroupsForStakeholder,
  isStakeholderSettingsPanelAdminOnly,
} from './shell/settingsNavModel';
import { withWorkspaceStoreNav } from './shell/workspaceStoreNav';
// Imported from its own module, not the shell barrel: the barrel would then
// depend on every panel, and the panels depend on the barrel for the theme.
// See the note in shell/index.ts for the crash that closed cycle produced.
import { SettingsPanelContent } from './shell/renderSettingsPanel';
import type { SettingsNavItem } from './shell';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';

/** Settings opens here when no specific panel is deep-linked (`settings` tab). */
const DEFAULT_PANEL = 'org-profile';

/**
 * Panels that left Settings, and where they went.
 *
 * A `settings:<panel>` deep link is a contract with everything that holds one:
 * Phil's surface manifest, the verification world view, a bookmark. Deleting a
 * panel without answering its link turns every one of those into a silent
 * fallback to the Settings home, which reads as the product losing the page.
 * These forward instead, so an old link still lands on the thing it named.
 *
 * `public-profile` moved to the Giving Map workspace, which has carried a real
 * composer (block ordering, appearance, live preview) since 2026-08-05. Two
 * editors over one record is how they drift apart.
 *
 * `export-reports` moved to the Report Studio on Finance > Reporting (T404,
 * 2026-09-22). Every report the old panel printed has a Studio template there,
 * and the data archive lives in Settings > Report standards. Settings holds
 * the standards; reports live where their figures live.
 */
export const REHOMED_PANELS: Record<string, string> = {
  'public-profile': 'discovery-map:public-profile',
  'export-reports': 'financials:reports',
  reports: 'financials:reports',
  'delete-account': 'security',
  'report-standards': 'organization-profile',
  export: 'organization-profile',
  'data-export': 'organization-profile',
  'agents-ai': 'phil-ai',
  skills: 'phil-ai',
  integrations: 'vault',
  notifications: 'org-profile',
  giving: 'discovery-map:public-profile',
  scene: 'org-profile',
};

function resolveInitialSettingsPanel(
  initialPanel: string | null | undefined,
  canManage: boolean,
): string {
  if (initialPanel == null || initialPanel === '') return DEFAULT_PANEL;
  const raw = String(initialPanel);
  const rehomedTo = REHOMED_PANELS[raw];
  if (rehomedTo && rehomedTo.includes(':')) return DEFAULT_PANEL;
  const target = rehomedTo || raw;
  if (!canManage && isOrgSettingsAdminOnlyPanel(target)) return DEFAULT_PANEL;
  return target;
}

type SettingsViewProps = {
  /**
   * The only prop left: a route parameter, parsed by the shell out of
   * `settings:<panel>`. The org, team, refresh and the can-manage
   * permission all come from WorkspaceDataContext now; receipts go through
   * `useToast()`, the one door (DR-007).
   */
  initialPanel?: string | null;
  /**
   * Rendered inside the Settings pop-up (`SettingsDialog`), which owns the
   * title. The layout drops its own page header so the dialog has one name.
   */
  embedded?: boolean;
};

/**
 * `initialPanel` stays a prop: which panel to open on is a route parameter the
 * shell parses out of `settings:<panel>`. Everything else is workspace data.
 */
const SettingsView = ({ initialPanel = null, embedded = false }: SettingsViewProps) => {
  const { nonprofit, team, refresh: onRefresh, canManageOrganizationSettings } = useWorkspaceData();
  const { principalKind, activeRoleTier, activePrincipal } = useStakeholderPrincipal();
  const isStakeholderPrincipal = Boolean(principalKind && principalKind !== 'nonprofit');
  const effectiveCanManage = isStakeholderPrincipal
    ? activeRoleTier === 'owner' || activeRoleTier === 'admin' || canManageOrganizationSettings
    : canManageOrganizationSettings;
  const homePanel = isStakeholderPrincipal
    ? defaultSettingsPanelForStakeholder(principalKind)
    : DEFAULT_PANEL;
  const isPanelAdminOnly = useCallback(
    (panelId: string | null | undefined) =>
      isStakeholderPrincipal
        ? isStakeholderSettingsPanelAdminOnly(principalKind, panelId)
        : isOrgSettingsAdminOnlyPanel(panelId),
    [isStakeholderPrincipal, principalKind],
  );
  const { setDashboardTab } = useWorkspace() as {
    setDashboardTab?: (tab: string) => void;
  };

  const [activePanel, setActivePanel] = useState<string>(() => {
    if (isStakeholderPrincipal && (initialPanel == null || initialPanel === '')) {
      return homePanel;
    }
    return resolveInitialSettingsPanel(initialPanel, effectiveCanManage);
  });

  const [prefillControlId, setPrefillControlId] = useState<string | null>(null);

  const toast = useToast();

  useEffect(() => {
    if (initialPanel == null || initialPanel === '') return;

    if (String(initialPanel) === 'integrations' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ml-open-connect-tools-modal'));
    }

    const rehomedTo = REHOMED_PANELS[String(initialPanel)];
    if (rehomedTo && rehomedTo.includes(':')) {
      setActivePanel(homePanel);
      setDashboardTab?.(rehomedTo);
      return;
    }

    const targetPanel = rehomedTo || String(initialPanel);
    if (!effectiveCanManage && isPanelAdminOnly(targetPanel)) {
      toast.info(ORG_SETTINGS_ADMIN_ONLY_MESSAGE);
      setActivePanel(homePanel);
      return;
    }
    setActivePanel(targetPanel);
  }, [effectiveCanManage, homePanel, initialPanel, isPanelAdminOnly, setDashboardTab, toast]);

  const navigateToOrgPanel = useCallback(
    (panelId: string) => {
      if (!effectiveCanManage && isPanelAdminOnly(panelId)) {
        toast.info(ORG_SETTINGS_ADMIN_ONLY_MESSAGE);
        return;
      }
      setActivePanel(panelId);
    },
    [effectiveCanManage, isPanelAdminOnly, toast],
  );

  const handleNavigate = useCallback(
    (item: SettingsNavItem) => {
      setPrefillControlId(null);
      if (item.jumpsToTab) {
        if (item.adminOnly && !effectiveCanManage) {
          toast.info(ORG_SETTINGS_ADMIN_ONLY_MESSAGE);
          return;
        }
        setDashboardTab?.(item.jumpsToTab);
        return;
      }
      navigateToOrgPanel(item.panel);
    },
    [effectiveCanManage, navigateToOrgPanel, setDashboardTab, toast],
  );

  const closePanel = useCallback(() => {
    setActivePanel(homePanel);
    setPrefillControlId(null);
  }, [homePanel]);

  const rawOrgName = typeof nonprofit?.name === 'string' ? nonprofit.name : null;
  const orgName = isStakeholderPrincipal
    ? (activePrincipal?.displayName ?? rawOrgName)
    : rawOrgName;
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : null;
  const workspaceStoreEnabled = useOrgFeatureFlag('workspace.store', nonprofitId);
  const navGroups = useMemo(
    () =>
      isStakeholderPrincipal
        ? getSettingsNavGroupsForStakeholder(principalKind)
        : withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, workspaceStoreEnabled),
    [isStakeholderPrincipal, principalKind, workspaceStoreEnabled],
  );
  const shownPanel =
    activePanel === 'workspace-store' && !workspaceStoreEnabled ? homePanel : activePanel;

  const blockedAdminPanel = !effectiveCanManage && isPanelAdminOnly(shownPanel);

  let content: React.ReactNode;
  if (blockedAdminPanel) {
    content = (
      <div style={{ maxWidth: 560 }}>
        <SettingsBackButton onClick={closePanel} />
        <p style={{ fontSize: '0.9rem', lineHeight: 1.6, color: T.muted, margin: 0 }}>
          {ORG_SETTINGS_ADMIN_ONLY_MESSAGE}
        </p>
      </div>
    );
  } else {
    content = (
      <SettingsPanelContent
        activePanel={shownPanel}
        principalKind={principalKind}
        nonprofit={nonprofit}
        team={team}
        canManage={effectiveCanManage}
        onRefresh={onRefresh}
        onClose={closePanel}
        prefillControlId={prefillControlId}
        onOpenPanel={setActivePanel}
      />
    );
  }

  return (
    <SettingsLayout
      activePanel={shownPanel}
      canManage={effectiveCanManage}
      onNavigate={handleNavigate}
      navGroups={navGroups}
      orgName={orgName}
      showHeader={!embedded}
    >
      {content}
    </SettingsLayout>
  );
};

export default SettingsView;
