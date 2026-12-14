import React, { Suspense, lazy } from 'react';
import type { RoleDoorKind } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { VaultTab } from '@features/financials';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { SettingsPanelHeader } from './SettingsPanelHeader';
import { SETTINGS_THEME as T } from './settingsTheme';
import { SettingsSubtab } from '@features/team';
import OrganizationProfile from '../OrganizationProfile';
import ViewSettingsPanel from '../ViewSettingsPanel';
import NotificationsPanel from '../NotificationsPanel';
import { OrganizationIdentityPanel } from '../organization';
import { GivingSettings } from '../giving';
import SecurityCompliance from '../security';
import BillingView from '../billing';
import { NonprofitSkillsPanel } from '../skills';
import { WebsiteImportCard } from '../skills/WebsiteImportCard';
import { DeleteAccountSection } from '../account';

void SettingsSubtab;

// Report standards carries the letterhead preview and its form; it loads when
// the panel opens, so the baseline Settings payload stays as it was (the same
// seam SecurityCompliance uses for enterprise sign-in).
const ReportStandardsPanel = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep the letterhead editor out of the baseline Settings payload.
  import('../report-standards').then((module) => ({ default: module.ReportStandardsPanel })),
);

const PhilAISettings = lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- Keep Phil AI calibration out of the baseline Settings payload.
    import('../PhilAISettings'),
);

const HelpSupportView = lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- Keep Help & Support FAQ out of the baseline Settings payload.
    import('../HelpSupportView'),
);

const StoreSharingSection = lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- Keep Workspace Store settings out of the baseline Settings payload.
    import('../store/StoreSharingSection'),
);

const LazyStakeholderSettingsPanels = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep role-scoped stakeholder Settings panels out of baseline nonprofit Settings payload.
  import('../panels/StakeholderSettingsPanels').then((m) => ({
    default: m.StakeholderSettingsPanels,
  })),
);

export type SettingsPanelContentProps = {
  activePanel: string;
  principalKind?: RoleDoorKind | null;
  nonprofit?: Record<string, unknown> | null;
  team?: Array<Record<string, unknown>>;
  canManage: boolean;
  onRefresh?: (() => void) | null;
  /** Return to the settings overview (rail stays visible). */
  onClose: () => void;
  /** Control to highlight when a panel is opened from a Phil suggestion. */
  prefillControlId?: string | null;
  /** Open another panel by id; a panel uses it to point at the editor that owns a field. */
  onOpenPanel?: ((panel: string) => void) | null;
};

const pillButtonStyle: React.CSSProperties = {
  padding: '0.42rem 0.9rem',
  borderRadius: T.radiusPill,
  border: `1px solid ${T.borderStrong}`,
  background: T.card,
  color: T.ink,
  fontFamily: T.font,
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
};

const TeamPermissionsOverview: React.FC<{
  nonprofitId?: unknown;
  team?: Array<Record<string, unknown>>;
  onRefresh?: (() => void) | null;
}> = ({ nonprofitId, team = [], onRefresh }) => {
  void nonprofitId;
  void team;
  void onRefresh;
  const { setDashboardTab } = useWorkspace() as {
    setDashboardTab?: (tab: string) => void;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', fontFamily: T.font }}>
      <SettingsPanelHeader title="Team" />

      <SettingsGroup title="Team and approvals">
        <SettingsRow
          first
          label="Approval routing"
          description="Manage who approves grants, donor mail, and financial coding in the Team workspace."
          control={
            <button
              type="button"
              style={pillButtonStyle}
              onClick={() => setDashboardTab?.('team:routing')}
            >
              Open Routing
            </button>
          }
        />
        <SettingsRow
          label="Team directory and roles"
          description="Invite teammates, update roles, and manage active seats in the Team workspace."
          control={
            <button
              type="button"
              style={pillButtonStyle}
              onClick={() => setDashboardTab?.('team:directory')}
            >
              Open Team
            </button>
          }
        />
      </SettingsGroup>
    </div>
  );
};
export const SettingsPanelContent: React.FC<SettingsPanelContentProps> = ({
  activePanel,
  principalKind = null,
  nonprofit,
  team,
  canManage,
  onRefresh,
  onClose,
  prefillControlId,
  onOpenPanel,
}) => {
  if (principalKind && principalKind !== 'nonprofit' && activePanel !== 'support') {
    return (
      <Suspense
        fallback={
          <SurfaceState
            state="loading"
            shape="rows"
            lines={4}
            label="Loading stakeholder settings"
          />
        }
      >
        <LazyStakeholderSettingsPanels
          activePanel={activePanel}
          principalKind={principalKind}
          canManage={canManage}
        />
      </Suspense>
    );
  }

  switch (activePanel) {
    case 'org-profile':
    case 'profile':
      // Profile is the settings home; no back control (the rail is the nav).
      return <OrganizationProfile />;
    case 'scene':
      return <ViewSettingsPanel onBack={onClose} />;
    case 'notifications':
      return <NotificationsPanel onBack={onClose} />;
    case 'delete-account':
      return <DeleteAccountSection />;
    case 'organization-profile':
      return (
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', fontFamily: T.font }}
        >
          <OrganizationIdentityPanel
            nonprofit={nonprofit}
            canManage={canManage}
            onBack={onClose}
            onRefresh={onRefresh}
            onOpenPanel={onOpenPanel}
          />
          <SettingsGroup title="Website import">
            <WebsiteImportCard
              nonprofitId={typeof nonprofit?.id === 'string' ? nonprofit.id : undefined}
            />
          </SettingsGroup>
        </div>
      );
    case 'report-standards':
      return (
        <Suspense
          fallback={
            <SurfaceState state="loading" shape="rows" lines={4} label="Loading report standards" />
          }
        >
          <ReportStandardsPanel
            nonprofit={nonprofit}
            canManage={canManage}
            onBack={onClose}
            onRefresh={onRefresh}
            onOpenPanel={onOpenPanel}
          />
        </Suspense>
      );
    case 'integrations':
    case 'vault':
      return (
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', fontFamily: T.font }}
        >
          <SettingsPanelHeader
            title="Vault"
            description="Encrypted credentials and what Phil can read across connected tools."
            actions={
              <button
                type="button"
                data-testid="settings-vault-open-connect-tools"
                style={pillButtonStyle}
                onClick={() => window.dispatchEvent(new CustomEvent('ml-open-connect-tools-modal'))}
              >
                Connect tools
              </button>
            }
          />
          <VaultTab
            nonprofitId={typeof nonprofit?.id === 'string' ? nonprofit.id : undefined}
            canManage={canManage}
          />
        </div>
      );
    case 'agents-ai':
    case 'phil-ai':
      return (
        <Suspense
          fallback={
            <SurfaceState state="loading" shape="rows" lines={4} label="Loading Phil settings" />
          }
        >
          <PhilAISettings
            nonprofit={nonprofit}
            team={team}
            onBack={onClose}
            canManageOrganizationSettings={canManage}
          />
        </Suspense>
      );
    case 'security':
      return (
        <SecurityCompliance
          nonprofit={nonprofit}
          canManage={canManage}
          onBack={onClose}
          prefillControlId={prefillControlId ?? undefined}
          onOpenPanel={onOpenPanel}
        />
      );
    case 'billing':
      return <BillingView nonprofit={nonprofit} team={team} onBack={onClose} />;
    case 'giving':
      return <GivingSettings nonprofit={nonprofit} onBack={onClose} canManage={canManage} />;
    case 'support':
      return (
        <Suspense
          fallback={
            <SurfaceState state="loading" shape="rows" lines={3} label="Loading help and support" />
          }
        >
          <HelpSupportView onBack={onClose} />
        </Suspense>
      );
    case 'workspace-store': {
      const storeNonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : undefined;
      if (!storeNonprofitId) {
        return <SurfaceState state="not-connected" source="the Workspace Store" connect={null} />;
      }
      const storeOrgName =
        typeof nonprofit?.name === 'string' && nonprofit.name.trim().length > 0
          ? nonprofit.name
          : 'your organization';
      return (
        <Suspense
          fallback={
            <SurfaceState state="loading" shape="rows" lines={4} label="Loading Workspace Store" />
          }
        >
          <StoreSharingSection
            nonprofitId={storeNonprofitId}
            orgName={storeOrgName}
            canManage={canManage}
          />
        </Suspense>
      );
    }
    case 'team-permissions':
      return (
        <TeamPermissionsOverview nonprofitId={nonprofit?.id} team={team} onRefresh={onRefresh} />
      );
    // 'export-reports' is no longer a Settings panel either (T404, 2026-09-22).
    // Every report it printed has a Studio template on Finance > Reporting,
    // and the data archive moved to Settings > Report standards. `SettingsView`
    // forwards the old deep link to the Studio's segment.
    // 'public-profile' is no longer a Settings panel. It moved to the Giving
    // Map workspace, which has carried a real composer since 2026-08-05, and
    // `SettingsView` forwards the deep link there rather than rendering a
    // second editor over the same record. The editor and its whole subtree were
    // deleted on 2026-08-14 once the route had been gone long enough to trust,
    // which is also what let `components/components/` go.
    case 'skills':
      return <NonprofitSkillsPanel nonprofit={nonprofit} onBack={onClose} canManage={canManage} />;
    // 'workspace' was a placeholder panel with no real settings; it is hidden
    // until workspace-level defaults actually exist.
    default:
      return null;
  }
};
