/**
 * @module features/skills/components/SkillRiskBadge
 *
 * Small risk indicator shown on a skill row. Reads-only skills show a quiet
 * "Read" chip; write skills show a clearer "Drafts for approval" chip so users
 * know an invocation is governed, not an instant mutation.
 */
import React from 'react';
import { colors, radius, typography } from '@styles/tokens';
import type { SkillRisk } from '../types';

export interface SkillRiskBadgeProps {
  risk: SkillRisk;
}

type BadgeStyle = { label: string; fg: string; bg: string; border: string };

const BADGE_BY_RISK: Record<SkillRisk, BadgeStyle> = {
  read_only: {
    label: 'Read',
    fg: colors.textLight,
    bg: colors.overlay4,
    border: colors.overlay8,
  },
  draft: {
    label: 'Needs confirm',
    fg: colors.warningDark,
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.28)',
  },
  commits_on_approve: {
    label: 'Drafts for approval',
    fg: colors.goldDark,
    bg: colors.goldTint10,
    border: colors.goldTint20,
  },
};

const SkillRiskBadge: React.FC<SkillRiskBadgeProps> = ({ risk }) => {
  const style = BADGE_BY_RISK[risk];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
        padding: '2px 8px',
        borderRadius: radius.pill,
        fontSize: typography.xs,
        fontWeight: Number(typography.bold),
        letterSpacing: '0.02em',
        color: style.fg,
        background: style.bg,
        border: `1px solid ${style.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {style.label}
    </span>
  );
};

SkillRiskBadge.displayName = 'SkillRiskBadge';

export default SkillRiskBadge;
