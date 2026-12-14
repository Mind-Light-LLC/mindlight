import { motion } from 'framer-motion';
import type { PhilSlashSkill } from './philSlashSkillGroups';

export interface PhilSlashSkillRowProps {
  skill: PhilSlashSkill;
  /** The workspace accent hex, already resolved by the menu. */
  accent: string;
  /** True when this row is the keyboard/hover selection. */
  isActive: boolean;
  /** Render index, used only for the stagger delay. */
  order: number;
  reduceMotion: boolean;
  onHover: () => void;
  onSelect: () => void;
}

/**
 * One skill row in the composer catalog.
 *
 * The whole row (token, label, goal, and the left rail) takes its colour from
 * the workspace accent on hover and on keyboard selection, so a person scanning
 * the list learns which part of the product a skill belongs to before they read
 * the words. Idle rows stay neutral: nine accents lit at once is a fruit salad,
 * and the group headers already carry the colour a resting eye needs.
 *
 * `color-mix` against `transparent` is how the tint stays legible in both
 * themes off ONE hex. A pre-baked rgba would need a second value per accent for
 * evening, and the pair would drift.
 */
export function PhilSlashSkillRow({
  skill,
  accent,
  isActive,
  order,
  reduceMotion,
  onHover,
  onSelect,
}: PhilSlashSkillRowProps) {
  return (
    <motion.div
      role="option"
      aria-selected={isActive}
      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.18,
        ease: 'easeOut',
        delay: reduceMotion ? 0 : Math.min(order, 8) * 0.025,
      }}
      onClick={onSelect}
      onMouseEnter={onHover}
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: '0.45rem 0.6rem',
        // The rail is always present and only gains colour when active, so a
        // row does not shift sideways as the selection moves down the list.
        borderLeft: `2px solid ${isActive ? accent : 'transparent'}`,
        borderRadius: '10px',
        cursor: 'pointer',
        background: isActive ? `color-mix(in srgb, ${accent} 12%, transparent)` : 'transparent',
        transition: 'background 0.15s, border-color 0.15s',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <span
          style={{
            fontSize: '0.78rem',
            fontWeight: 700,
            color: isActive
              ? `color-mix(in srgb, ${accent} 78%, var(--ml-color-text-primary, #1a1a17))`
              : 'var(--ml-color-text-primary, #1a1a17)',
          }}
        >
          /{skill.id}
        </span>
        <span
          style={{
            fontSize: '0.65rem',
            color: 'var(--ml-color-text-muted, #888)',
            fontStyle: 'italic',
            flexShrink: 0,
          }}
        >
          {skill.label}
        </span>
      </div>
      <div
        style={{
          fontSize: '0.66rem',
          color: 'var(--ml-color-text-muted, #5f5a50)',
          marginTop: '0.1rem',
          lineHeight: 1.3,
        }}
      >
        {skill.goal}
      </div>
    </motion.div>
  );
}
