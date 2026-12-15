import React, { useState } from 'react';
import { PhilSettingsAgentAccess } from '@features/phil';
import { TextPhilCard } from '@features/verification';
import PhilTranscriptViewer from './PhilTranscriptViewer';
import { PhilAIProviderSection } from './components/phil-ai/PhilAIProviderSection';
import { PhilMcpQuickConnect } from './components/phil-ai/PhilMcpQuickConnect';
import { PhilPrivacyTogglesGroup } from './components/phil-ai/PhilPrivacyTogglesGroup';
import { OrgSkillsSection } from './skills/OrgSkillsSection';
import { SettingsPanelHeader, SettingsSection, SETTINGS_THEME as T } from './shell';

type PhilAISettingsProps = {
  /** Accepted for shell compatibility; the rail owns navigation. */
  onBack?: () => void;
  nonprofit?: Record<string, unknown> | null;
  team?: Array<Record<string, unknown>>;
  canManageOrganizationSettings?: boolean;
};

/**
 * Simplified Settings > Phil panel:
 *   1. Text Phil from your phone (personal verified SMS / iMessage link)
 *   2. Custom /skills created by the workspace
 *   3. Outside agents (MCP) and workspace AI privacy toggles
 */
const PhilAISettings: React.FC<PhilAISettingsProps> = ({
  nonprofit = null,
  canManageOrganizationSettings = true,
}) => {
  const [showHistory, setShowHistory] = useState(false);
  const npId = typeof nonprofit?.id === 'string' && nonprofit.id ? nonprofit.id : undefined;

  if (showHistory && canManageOrganizationSettings) {
    return (
      <PhilTranscriptViewer
        nonprofitId={npId}
        onBack={() => setShowHistory(false)}
        backLabel="Back to Phil"
      />
    );
  }

  return (
    <div style={{ width: '100%', fontFamily: T.font, paddingBottom: '3rem' }}>
      <SettingsPanelHeader
        title="Phil"
        note="Phone access, custom workspace skills, and outside agent governance."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
        <PhilAIProviderSection
          nonprofitId={npId}
          canManage={Boolean(canManageOrganizationSettings)}
        />

        <SettingsSection
          title="Text Phil from your phone"
          description="Verify your phone number to text Phil in one thread with your workspace."
        >
          <TextPhilCard />
        </SettingsSection>

        <OrgSkillsSection nonprofitId={npId} canManage={canManageOrganizationSettings} />

        {npId ? (
          <>
            <SettingsSection
              title="Outside agents (MCP)"
              description="Let Claude, ChatGPT, Cursor, or custom MCP clients read permitted records and stage actions for human approval."
            >
              <div style={{ padding: '1rem 1.25rem', fontSize: '0.85rem' }}>
                <PhilSettingsAgentAccess nonprofitId={npId} />
                <PhilMcpQuickConnect mcpUrl="https://mindlight.studio/mcp" />
              </div>
            </SettingsSection>

            <PhilPrivacyTogglesGroup
              nonprofitId={npId}
              canManage={Boolean(canManageOrganizationSettings)}
              onOpenHistory={canManageOrganizationSettings ? () => setShowHistory(true) : undefined}
            />
          </>
        ) : null}
      </div>
    </div>
  );
};

export default PhilAISettings;
