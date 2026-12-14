/**
 * @module features/skills/components/SkillGroup
 *
 * Renders one domain group: an uppercase header followed by its skill rows.
 * Each row's index into the flattened visible list is `flatOffset + i`, which
 * the palette uses to track the single active (arrow-key) row across groups.
 */
import React from 'react';
import { colors, typography } from '@styles/tokens';
import SkillPaletteItem from './SkillPaletteItem';
import type { SkillEntry, SkillGroup as SkillGroupModel } from '../types';

export interface SkillGroupProps {
  group: SkillGroupModel;
  /** Index in the flattened list at which this group's first skill sits. */
  flatOffset: number;
  activeIndex: number;
  optionIdPrefix: string;
  onSelect: (skill: SkillEntry) => void;
  onHoverIndex: (index: number) => void;
}

const SkillGroup: React.FC<SkillGroupProps> = ({
  group,
  flatOffset,
  activeIndex,
  optionIdPrefix,
  onSelect,
  onHoverIndex,
}) => (
  <div role="group" aria-label={group.label} style={{ marginBottom: '0.5rem' }}>
    <div
      style={{
        padding: '0.5rem 0.75rem 0.25rem',
        fontSize: typography.xs,
        fontWeight: Number(typography.bold),
        letterSpacing: typography.caps,
        textTransform: 'uppercase',
        color: colors.textTertiary,
      }}
    >
      {group.label}
    </div>
    {group.skills.map((skill, i) => {
      const flatIndex = flatOffset + i;
      return (
        <SkillPaletteItem
          key={skill.name}
          skill={skill}
          isActive={flatIndex === activeIndex}
          optionId={`${optionIdPrefix}-${flatIndex}`}
          onSelect={onSelect}
          onHover={() => onHoverIndex(flatIndex)}
        />
      );
    })}
  </div>
);

SkillGroup.displayName = 'SkillGroup';

export default SkillGroup;
