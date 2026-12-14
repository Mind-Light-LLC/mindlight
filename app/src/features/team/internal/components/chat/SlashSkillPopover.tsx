import React from 'react';
import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import type { SkillEntry } from '@features/skills';

interface SlashSkillPopoverProps {
  skills: SkillEntry[];
  activeIndex: number;
  onSelect: (skill: SkillEntry) => void;
  onHoverIndex: (index: number) => void;
}

const RISK_LABELS: Record<SkillEntry['risk'], string | null> = {
  read_only: null,
  draft: 'Drafts with Phil',
  commits_on_approve: 'Needs approval',
};

const rowStyle: React.CSSProperties = {
  padding: '0.6rem 1rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  cursor: 'pointer',
  borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.02))',
  transition: 'background 0.2s',
};

/** "/" skill picker: run a workspace skill from the chat composer. */
const SlashSkillPopover = ({
  skills,
  activeIndex,
  onSelect,
  onHoverIndex,
}: SlashSkillPopoverProps) => {
  if (skills.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      style={{
        position: 'absolute',
        bottom: 'calc(100% + 10px)',
        left: '2.5rem',
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '16px',
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
        boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
        width: '340px',
        overflow: 'hidden',
        zIndex: 100,
      }}
    >
      <div
        style={{
          padding: '0.5rem 1rem',
          background: 'var(--ml-color-bg-surface, #fafafa)',
          fontSize: '0.62rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-muted, #888)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        Skills
      </div>
      <div
        role="listbox"
        aria-label="Workspace skills"
        style={{ maxHeight: '260px', overflowY: 'auto' }}
      >
        {skills.map((skill, index) => {
          const riskLabel = RISK_LABELS[skill.risk];
          const isActive = index === activeIndex;
          return (
            <div
              key={skill.name}
              role="option"
              aria-selected={isActive}
              onClick={() => onSelect(skill)}
              onMouseEnter={() => onHoverIndex(index)}
              style={{
                ...rowStyle,
                background: isActive ? 'rgba(212,175,55,0.08)' : 'transparent',
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '10px',
                  background: 'rgba(212,175,55,0.14)',
                  color: '#B8860B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Zap size={15} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                  }}
                >
                  {skill.label}
                </div>
                <div
                  style={{
                    fontSize: '0.65rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  /{skill.name} · {skill.description}
                </div>
              </div>
              {riskLabel && (
                <div
                  style={{
                    fontSize: '0.6rem',
                    fontWeight: 800,
                    color: '#B8860B',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {riskLabel}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div
        style={{
          padding: '0.4rem 1rem',
          background: 'var(--ml-color-bg-surface, #fafafa)',
          fontSize: '0.62rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-muted, #999)',
        }}
      >
        ↑↓ to navigate · Enter to run · Esc to dismiss
      </div>
    </motion.div>
  );
};

export default SlashSkillPopover;
