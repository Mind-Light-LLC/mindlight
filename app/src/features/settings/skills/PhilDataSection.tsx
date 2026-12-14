/**
 * @module features/settings/skills/PhilDataSection
 *
 * Section 2 of the Skills settings panel: "Your data and access", the controls
 * that put the admin in command of what Phil can reach. It composes existing
 * pieces only:
 *   - {@link WebsiteImportCard} (re-runs the existing website-import wizard)
 *   - `PhilSettingsIntegrations` from `@features/phil` (API keys, webhooks, and
 *     the exportable Phil context bundle; these route to phil-ops unchanged)
 * plus a short forward-looking note about the coming skill developer.
 */
import React from 'react';
import { PhilSettingsIntegrations } from '@features/phil';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { WebsiteImportCard } from './WebsiteImportCard';

type PhilDataSectionProps = {
  nonprofitId: string | undefined;
};

export function PhilDataSection({ nonprofitId }: PhilDataSectionProps) {
  return (
    <SettingsSection
      title="Your data and access"
      description="Connect the data Phil works from and manage how outside tools reach it. You stay in command: Phil only acts on what you wire up here."
    >
      <WebsiteImportCard nonprofitId={nonprofitId} />

      <div style={{ borderTop: `1px solid ${T.borderSubtle}`, padding: '1rem 1.1rem' }}>
        {nonprofitId ? (
          <PhilSettingsIntegrations nonprofitId={nonprofitId} activeConversationId={null} />
        ) : (
          <p style={{ margin: 0, fontSize: '0.8rem', color: T.muted }}>
            Select an organization to manage API keys, webhooks, and the Phil context bundle.
          </p>
        )}
      </div>

      <div
        style={{
          borderTop: `1px solid ${T.borderSubtle}`,
          padding: '0.9rem 1.1rem',
          background: T.surface,
          fontSize: '0.76rem',
          lineHeight: 1.55,
          color: T.muted,
        }}
      >
        <strong style={{ color: T.ink }}>Coming soon: build your own skills.</strong> A nonprofit
        skill developer is on the way, so you will be able to wire and configure Phil&apos;s
        capabilities for your team. For now, these are the capabilities Phil ships with and the data
        controls you manage.
      </div>
    </SettingsSection>
  );
}
