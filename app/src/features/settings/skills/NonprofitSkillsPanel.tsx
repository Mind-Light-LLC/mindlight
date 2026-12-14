/**
 * @module features/settings/skills/NonprofitSkillsPanel
 *
 * Settings > Skills: the nonprofit's Phil command center. An admin sees what
 * Phil can do (the read-only capability catalog) and wires the data + access
 * Phil works from. This panel is a composition, not a rebuild:
 *   - Section 1 reuses the skills catalog (`@features/skills` -> useSkillCatalog).
 *   - Section 2 reuses `PhilSettingsIntegrations` (`@features/phil`) and the
 *     existing website-import wizard handoff.
 *
 * Admin-only (gated by the nav model `adminOnly` + `orgSettingsPanels`). Themed
 * with the warm-paper `SETTINGS_THEME` tokens, not the dark `@components/ui`
 * primitives. This is the precursor to a future nonprofit skill developer, so
 * the sections are kept independent for later per-capability configuration.
 */
import React from 'react';
import { DevelopersSettingsSection } from '@features/developers';
import { SettingsBackButton } from '../components/settingsUi';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { SkillCatalogSection } from './SkillCatalogSection';
import { SkillRegistrySection } from './SkillRegistrySection';
import { OrgSkillsSection } from './OrgSkillsSection';
import { PhilDataSection } from './PhilDataSection';

void SettingsBackButton;
void SettingsGroup;
void SettingsRow;

export type NonprofitSkillsPanelProps = {
  nonprofit?: Record<string, unknown> | null;
  /** Return to the settings overview (rail stays visible). */
  onBack: () => void;
  /** Whether the current member can manage organization settings. */
  canManage?: boolean;
};

function readNonprofitId(
  nonprofit: Record<string, unknown> | null | undefined,
): string | undefined {
  const id = nonprofit?.id;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

export function NonprofitSkillsPanel({
  nonprofit = null,
  canManage = true,
}: NonprofitSkillsPanelProps) {
  const nonprofitId = readNonprofitId(nonprofit);

  return (
    <div style={{ width: '100%', fontFamily: T.font, paddingBottom: '4rem' }}>
      <header style={{ marginBottom: '1.5rem' }}>
        <h1
          style={{
            margin: 0,
            fontSize: '1.5rem',
            fontWeight: 700,
            letterSpacing: '-0.01em',
            color: T.ink,
          }}
        >
          Skills
        </h1>
      </header>

      {!canManage ? (
        <div
          style={{
            marginBottom: '1.25rem',
            padding: '0.75rem 1rem',
            borderRadius: 12,
            border: `1px solid ${T.borderSubtle}`,
            background: T.surface,
            fontSize: '0.8rem',
            color: T.muted,
          }}
        >
          You can review Phil&apos;s capabilities here. Wiring data and access requires an
          organization administrator.
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SkillRegistrySection />
        <SkillCatalogSection />
        <OrgSkillsSection nonprofitId={nonprofitId} canManage={canManage} />
        <PhilDataSection nonprofitId={nonprofitId} />
        <DevelopersSettingsSection nonprofitId={nonprofitId} />
      </div>
    </div>
  );
}
