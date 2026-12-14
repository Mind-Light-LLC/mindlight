import React, { useCallback, useEffect, useState } from 'react';
import {
  stakeholderSettingsDataApi,
  type NonNonprofitRoleDoorKind,
  type StakeholderSettingsBundle,
} from '@api';
import { useToast } from '@components/ui/Toast';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useAuth } from '@contexts/AuthContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { mapPrincipalToPhilRole } from '@features/phil';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { SettingsPanelHeader } from '../shell/SettingsPanelHeader';
import {
  STAKEHOLDER_INPUT_STYLE,
  STAKEHOLDER_PRIMARY_BTN_STYLE,
  StakeholderMatchingRulesPanel,
} from './StakeholderMatchingRulesPanel';
import {
  StakeholderAuditInvitePanel,
  StakeholderPassDisbursementsPanel,
} from './StakeholderPassAndAuditPanels';
import {
  StakeholderChannelsMcpPanel,
  StakeholderPeopleHatsPanel,
} from './StakeholderPeopleAndChannelsPanels';

export interface StakeholderSettingsPanelsProps {
  activePanel: string;
  principalKind: NonNonprofitRoleDoorKind;
  canManage: boolean;
}

export function StakeholderSettingsPanels({
  activePanel,
  principalKind,
  canManage,
}: StakeholderSettingsPanelsProps): React.ReactElement {
  const { user } = useAuth();
  const principalCtx = useStakeholderPrincipal();
  const toast = useToast();

  const principalId = principalCtx.activePrincipal?.id ?? 'principal-preview';
  const userId = user?.id ?? 'user-preview';
  const philRole = mapPrincipalToPhilRole(principalKind, principalCtx.activeRoleTier ?? 'owner');

  const [bundle, setBundle] = useState<StakeholderSettingsBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(principalCtx.activePrincipal?.id));
  const [error, setError] = useState<Error | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [displayName, setDisplayName] = useState(principalCtx.activePrincipal?.displayName ?? '');
  const [domain, setDomain] = useState(principalCtx.activePrincipal?.domain ?? '');
  const [charterNote, setCharterNote] = useState('');
  const [slackTeamId, setSlackTeamId] = useState('');
  const [mcpEnabled, setMcpEnabled] = useState(false);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!principalCtx.activePrincipal?.id) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void stakeholderSettingsDataApi
      .loadStakeholderSettingsBundle({
        principalId: principalCtx.activePrincipal.id,
        userId,
      })
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error);
          setLoading(false);
          return;
        }
        setBundle(res.data);
        if (res.data) {
          setDisplayName(res.data.principal.display_name);
          setDomain(res.data.principal.domain ?? '');
          const ch = res.data.principal.metadata?.channel_scopes as
            { slackTeamId?: string | null; mcpEnabled?: boolean } | undefined;
          setSlackTeamId(ch?.slackTeamId ?? res.data.csrPolicy?.slack_team_id ?? '');
          setMcpEnabled(Boolean(ch?.mcpEnabled ?? res.data.csrPolicy?.mcp_enabled));
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [principalCtx.activePrincipal?.id, reloadTick, userId]);

  if (loading) {
    return (
      <SurfaceState state="loading" shape="rows" lines={4} label="Loading stakeholder settings" />
    );
  }
  if (error) {
    return <SurfaceState state="error" message={error.message} retry={reload} />;
  }

  const handleSaveProfile = async () => {
    const res = await stakeholderSettingsDataApi.updateStakeholderProfileSettings({
      principalId,
      displayName: displayName.trim() || principalCtx.activePrincipal?.displayName || 'Account',
      domain: principalKind === 'beneficiary' ? null : domain,
      metadata: {
        ...(bundle?.principal.metadata ?? {}),
        charter_note: charterNote.trim() || undefined,
      },
    });
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Profile settings updated.');
    void principalCtx.refreshMemberships();
    reload();
  };

  const handleSaveChannels = async () => {
    const res = await stakeholderSettingsDataApi.updateChannelAndMcpScopes({
      principalId,
      principalKind,
      slackTeamId,
      mcpEnabled,
      allowedMcpScopes: ['clearinghouse:read', 'shifts:stage'],
      currentMetadata: bundle?.principal.metadata,
    });
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Slack and MCP scopes saved.');
    reload();
  };

  const subProps = { principalKind, principalId, bundle, canManage, onReload: reload };
  if (activePanel === 'billing') return <StakeholderMatchingRulesPanel {...subProps} />;
  if (activePanel === 'vault') return <StakeholderPassDisbursementsPanel {...subProps} />;
  if (activePanel === 'security') return <StakeholderAuditInvitePanel {...subProps} />;
  if (activePanel === 'team-permissions') {
    return <StakeholderPeopleHatsPanel principalKind={principalKind} principalCtx={principalCtx} />;
  }
  if (activePanel === 'integrations' || activePanel === 'phil-ai') {
    return (
      <StakeholderChannelsMcpPanel
        activePanel={activePanel}
        targetNonprofitId={principalCtx.targetNonprofitId}
        philRole={philRole}
        slackTeamId={slackTeamId}
        mcpEnabled={mcpEnabled}
        onChangeSlackTeamId={setSlackTeamId}
        onChangeMcpEnabled={setMcpEnabled}
        onSave={() => void handleSaveChannels()}
      />
    );
  }

  const navTitle =
    stakeholderSettingsDataApi.getStakeholderSettingsNavGroups(principalKind)[0]?.items[0]?.label ??
    'Profile & Charter';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title={navTitle}
        description={
          principalKind === 'beneficiary'
            ? 'Zero-PII profile: display alias only. Mind Light never stores residential address or SSN.'
            : 'Manage display name, verified domain, and charter or social impact notes.'
        }
      />
      <SettingsGroup title="Account identity">
        <SettingsRow
          first
          stack
          label={principalKind === 'beneficiary' ? 'Display alias' : 'Display name'}
          control={
            <input
              aria-label="Display name"
              style={STAKEHOLDER_INPUT_STYLE}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          }
        />
        {principalKind !== 'beneficiary' && principalKind !== 'donor' ? (
          <SettingsRow
            stack
            label="Verified domain"
            control={
              <input
                aria-label="Verified domain"
                style={STAKEHOLDER_INPUT_STYLE}
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              />
            }
          />
        ) : null}
        <SettingsRow
          stack
          label="Charter or stewardship note"
          control={
            <input
              aria-label="Charter or stewardship note"
              style={STAKEHOLDER_INPUT_STYLE}
              value={charterNote}
              onChange={(e) => setCharterNote(e.target.value)}
            />
          }
        />
      </SettingsGroup>
      <div>
        <button
          type="button"
          style={STAKEHOLDER_PRIMARY_BTN_STYLE}
          data-testid="save-stakeholder-profile-btn"
          onClick={() => void handleSaveProfile()}
        >
          Save profile
        </button>
      </div>
    </div>
  );
}
