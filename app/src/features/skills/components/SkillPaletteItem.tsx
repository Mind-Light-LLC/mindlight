/**
 * @module features/skills/components/SkillPaletteItem
 *
 * One selectable skill row: label, short description, and a risk badge. Rendered
 * as a semantic button so it is keyboard- and screen-reader-friendly. The active
 * (arrow-key highlighted) row is styled and marked aria-selected for the
 * listbox/option pattern the palette uses.
 */
import React, { useEffect, useRef } from 'react';
import { colors, radius, typography } from '@styles/tokens';
import SkillRiskBadge from './SkillRiskBadge';
import type { SkillEntry } from '../types';

export interface SkillPaletteItemProps {
  skill: SkillEntry;
  isActive: boolean;
  optionId: string;
  onSelect: (skill: SkillEntry) => void;
  onHover: () => void;
}

const SkillPaletteItem: React.FC<SkillPaletteItemProps> = ({
  skill,
  isActive,
  optionId,
  onSelect,
  onHover,
}) => {
  const ref = useRef<HTMLButtonElement>(null);

  // Keep the active row in view as the user arrows through results. `auto`
  // honors the OS reduced-motion setting (no smooth animation).
  useEffect(() => {
    if (isActive) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [isActive]);

  return (
    <button
      ref={ref}
      type="button"
      role="option"
      id={optionId}
      aria-selected={isActive}
      onClick={() => onSelect(skill)}
      onMouseMove={onHover}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        width: '100%',
        textAlign: 'left',
        padding: '0.6rem 0.75rem',
        border: '1px solid transparent',
        borderRadius: radius.lg,
        background: isActive ? colors.goldTint10 : 'transparent',
        borderColor: isActive ? colors.goldTint20 : 'transparent',
        cursor: 'pointer',
        color: colors.textPrimary,
      }}
    >
      <span style={{ minWidth: 0, flex: 1 }}>
        <span
          style={{
            display: 'block',
            fontSize: typography.md,
            fontWeight: Number(typography.semibold),
            color: colors.textPrimary,
            lineHeight: 1.3,
          }}
        >
          {skill.label}
        </span>
        <span
          style={{
            display: '-webkit-box',
            fontSize: typography.sm,
            color: colors.textLight,
            lineHeight: 1.4,
            marginTop: 2,
            overflow: 'hidden',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {skill.description}
        </span>
      </span>
      <SkillRiskBadge risk={skill.risk} />
    </button>
  );
};

SkillPaletteItem.displayName = 'SkillPaletteItem';

export default SkillPaletteItem;
