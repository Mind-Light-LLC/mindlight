import { neutralGlass } from '@styles/accentGlass';
import { motion, useReducedMotion } from 'framer-motion';
import { accentForTab } from '../../shell/navigation';
import type { PhilSlashSkillGroup } from './philSlashSkillGroups';
import { PhilSlashSkillRow } from './PhilSlashSkillRow';

export interface PhilSlashSkillMenuProps {
  /** Matches grouped by workspace, in workspace order. */
  groups: PhilSlashSkillGroup[];
  /** Index into the FLATTENED groups, which is the order rows render in. */
  selectedIdx: number;
  onHover: (index: number) => void;
  onSelect: (skillId: string) => void;
}

/**
 * Dropdown shown above the composer when the user types "/" to invoke a skill.
 *
 * Grouped by workspace, in workspace order, each group carrying the accent of
 * the tab it belongs to. The accent is resolved through `accentForTab`, the same
 * function the dashboard chrome uses, so the Grants header here is the Grants
 * purple there by construction rather than by two maps agreeing.
 *
 * Rows are numbered across groups, not within them, because the arrow keys walk
 * the flattened list. `flatIndex` is what keeps the two in step.
 */
export function PhilSlashSkillMenu({
  groups,
  selectedIdx,
  onHover,
  onSelect,
}: PhilSlashSkillMenuProps) {
  const reduceMotion = useReducedMotion();
  let flatIndex = -1;

  return (
    <motion.div
      role="listbox"
      aria-label="Mind Light skills catalog"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        width: '100%',
        maxWidth: '380px',
        marginBottom: '8px',
        background: String(neutralGlass().background),
        border:
          '1px solid color-mix(in srgb, var(--ml-color-accent-gold, #b8933f) 35%, transparent)',
        borderRadius: '16px',
        boxShadow: '0 10px 25px rgba(15, 23, 42, 0.08)',
        zIndex: 50,
        maxHeight: '320px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        padding: '0.4rem',
        transformOrigin: 'bottom left',
      }}
    >
      <div
        style={{
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.05em',
          color: 'var(--ml-color-text-muted, #7c6f57)',
          padding: '0.3rem 0.6rem 0.2rem',
          textTransform: 'uppercase',
        }}
      >
        Mind Light Skills Catalog
      </div>
      {groups.map((group) => {
        const accent = accentForTab(group.workspace);
        return (
          <div key={group.workspace} role="group" aria-label={group.label}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.58rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: accent,
                padding: '0.5rem 0.6rem 0.25rem',
              }}
            >
              <span
                aria-hidden
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: accent,
                  flexShrink: 0,
                }}
              />
              {group.label}
            </div>
            {group.skills.map((skill) => {
              flatIndex += 1;
              const index = flatIndex;
              return (
                <PhilSlashSkillRow
                  key={skill.id}
                  skill={skill}
                  accent={accent}
                  isActive={index === selectedIdx}
                  order={index}
                  reduceMotion={Boolean(reduceMotion)}
                  onHover={() => onHover(index)}
                  onSelect={() => onSelect(skill.id)}
                />
              );
            })}
          </div>
        );
      })}
    </motion.div>
  );
}
