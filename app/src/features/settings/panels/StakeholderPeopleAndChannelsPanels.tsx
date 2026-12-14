import React from 'react';
import type { NonNonprofitRoleDoorKind } from '@api';
import Checkbox from '@components/ui/Checkbox';
import type { StakeholderPrincipalContextValue } from '@contexts/StakeholderPrincipalContext';
import { PhilConnectorCard, type PhilStakeholderRole } from '@features/phil';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { SettingsPanelHeader } from '../shell/SettingsPanelHeader';
import {
  STAKEHOLDER_INPUT_STYLE,
  STAKEHOLDER_PILL_BTN_STYLE,
  STAKEHOLDER_PRIMARY_BTN_STYLE,
} from './StakeholderMatchingRulesPanel';
import { PolicyKnowledgeHubSection } from './PolicyKnowledgeHubSection';

export function StakeholderPeopleHatsPanel(props: {
  principalKind: NonNonprofitRoleDoorKind;
  principalCtx: StakeholderPrincipalContextValue;
}): React.ReactElement {
  const { principalKind, principalCtx } = props;
  const hats = principalCtx.memberships;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title="Seats & Multi-Hat Memberships"
        description="Manage account seats and switch across board, foundation, corporate, or nonprofit hats."
      />
      <SettingsGroup title="Your active hats">
        {hats.length === 0 ? (
          <SettingsRow
            first
            label="Single active seat"
            description={`Role tier: ${principalCtx.activeRoleTier ?? 'owner'}`}
          />
        ) : (
          hats.map((hat, idx) => (
            <SettingsRow
              key={hat.id}
              first={idx === 0}
              label={hat.principal?.displayName ?? hat.principalId}
              description={`${hat.principal?.principalKind ?? principalKind} (${hat.roleTier})`}
              control={
                <button
                  type="button"
                  style={STAKEHOLDER_PILL_BTN_STYLE}
                  disabled={hat.id === principalCtx.activeMembership?.id}
                  onClick={() => void principalCtx.switchPrincipal(hat.id)}
                >
                  {hat.id === principalCtx.activeMembership?.id ? 'Current hat' : 'Switch hat'}
                </button>
              }
            />
          ))
        )}
      </SettingsGroup>
    </div>
  );
}

export function StakeholderChannelsMcpPanel(props: {
  activePanel: string;
  targetNonprofitId: string | null;
  philRole: PhilStakeholderRole;
  slackTeamId: string;
  mcpEnabled: boolean;
  onChangeSlackTeamId: (next: string) => void;
  onChangeMcpEnabled: (next: boolean) => void;
  onSave: () => void;
}): React.ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title={
          props.activePanel === 'phil-ai'
            ? 'Phil Authority & MCP Scopes'
            : 'Slack & Bilateral Connectors'
        }
        description="Connect channels and opt into MCP read/stage scopes. External writes always stage for human review."
      />
      <SettingsGroup title="Connectors">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '0.6rem 0' }}>
          <PhilConnectorCard
            providerKey="quickbooks"
            providerName="QuickBooks & Ledger Sync"
            nonprofitId={props.targetNonprofitId}
            role={props.philRole}
            compact
          />
          <PhilConnectorCard
            providerKey="givebutter"
            providerName="Givebutter Partner Feed"
            nonprofitId={props.targetNonprofitId}
            role={props.philRole}
            compact
          />
        </div>
      </SettingsGroup>
      <SettingsGroup title="Slack & MCP governance">
        <SettingsRow
          first
          stack
          label="Slack workspace ID"
          control={
            <input
              aria-label="Slack workspace ID"
              style={STAKEHOLDER_INPUT_STYLE}
              value={props.slackTeamId}
              onChange={(e) => props.onChangeSlackTeamId(e.target.value)}
            />
          }
        />
        <SettingsRow
          label="Enable scoped MCP server access"
          description="External MCP requests stage to Needs You and never execute unreviewed writes."
          control={
            <Checkbox
              aria-label="Enable scoped MCP server access"
              checked={props.mcpEnabled}
              onChange={(e) => props.onChangeMcpEnabled(e.target.checked)}
            />
          }
        />
      </SettingsGroup>
      <PolicyKnowledgeHubSection nonprofitId={props.targetNonprofitId} />
      <div>
        <button
          type="button"
          style={STAKEHOLDER_PRIMARY_BTN_STYLE}
          data-testid="save-channel-scopes-btn"
          onClick={props.onSave}
        >
          Save channel &amp; MCP scopes
        </button>
      </div>
    </div>
  );
}
