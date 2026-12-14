/**
 * @module features/settings/skills/SkillRegistrySection
 *
 * "Phil's skills": the things that ANSWER a turn.
 *
 * This sits above the capability catalog deliberately, because the two are
 * different and the order says which one a person came for. A capability is a
 * read tool the model may call mid-turn (`list_open_grants`); a skill is what
 * handles the request end to end (`grant_draft`). Until this section existed the
 * settings page showed only the first, so every skill in the engine was
 * invisible to the people who own the product.
 *
 * Reads `PHIL_SKILL_CATALOG`, generated from the engine's own `SkillContract`
 * literals, so this list cannot claim a skill the engine does not register. A
 * Deno test fails the build if the two ever disagree.
 */
import React from 'react';
import { PHIL_SKILL_CATALOG } from '@features/phil';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { SkillRegistryRow } from './SkillRegistryRow';

export function SkillRegistrySection() {
  const skills = PHIL_SKILL_CATALOG;
  const approvalCount = skills.filter((s) => s.approvalClass !== 'read_only').length;

  return (
    <SettingsSection
      title="Phil's skills"
      description={`The ${skills.length} skills Phil can run end to end. ${
        approvalCount === 0
          ? 'None of them change your data without asking.'
          : `${skills.length - approvalCount} only read your data; the other ${approvalCount} stage a change for you to approve.`
      } Open any skill to see what starts it and when Phil stands down.`}
    >
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="skill-registry-list">
        {skills.map((skill) => (
          <SkillRegistryRow key={skill.name} skill={skill} />
        ))}
      </ul>
      <p
        style={{
          margin: 0,
          padding: '0.7rem 1.1rem 0',
          fontSize: '0.72rem',
          lineHeight: 1.55,
          color: T.muted,
          borderTop: `1px solid ${T.borderSubtle}`,
        }}
      >
        Skills answer a request. The capabilities below are the individual reads Phil can run while
        answering one.
      </p>
    </SettingsSection>
  );
}
