/**
 * @module features/settings/skills/SkillCatalogSection
 *
 * Section 1 of the Skills settings panel: a read-only view of "what Phil can
 * do for your org". It reuses the existing skills catalog (`useSkillCatalog`
 * from `@features/skills`, which loads `PHIL_CAPABILITY_CATALOG` on demand) and renders
 * the grouped capabilities as expandable rows: collapsed shows a label, short
 * description, and access / approval badge; expanded reveals the full Phil
 * explanation and the data points (inputs) the skill takes in. It never
 * duplicates the catalog and never invokes a skill.
 */
import React from 'react';
import { useSkillCatalog } from '@features/skills';
import type { SkillGroup } from '@features/skills';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { SkillCatalogRow } from './SkillCatalogRow';

function DomainGroup({ group }: { group: SkillGroup }) {
  return (
    <div>
      <h3
        style={{
          margin: 0,
          padding: '0.7rem 1.1rem 0.35rem',
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: T.muted,
        }}
      >
        {group.label}
      </h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {group.skills.map((skill) => (
          <SkillCatalogRow key={skill.name} skill={skill} />
        ))}
      </ul>
    </div>
  );
}

export function SkillCatalogSection() {
  const { groups, totalAvailable, loading } = useSkillCatalog('');
  const description = loading
    ? 'The capabilities Phil can run for your organization, grouped by area. Open any skill to see the full explanation and the data it takes in.'
    : `The ${totalAvailable} capabilities Phil can run for your organization, grouped by area. Open any skill to see the full explanation and the data it takes in.`;

  return (
    <SettingsSection title="What Phil can do" description={description}>
      {loading ? (
        <div
          role="status"
          style={{ padding: '1.1rem 1.25rem', fontSize: '0.82rem', color: T.muted }}
        >
          Loading what Phil can do.
        </div>
      ) : groups.length === 0 ? (
        <div style={{ padding: '1.1rem 1.25rem', fontSize: '0.82rem', color: T.muted }}>
          No capabilities are available for your current plan yet.
        </div>
      ) : (
        <div>
          {groups.map((group) => (
            <DomainGroup key={group.domain} group={group} />
          ))}
        </div>
      )}
    </SettingsSection>
  );
}
