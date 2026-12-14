import React from 'react';
import { motion } from 'framer-motion';

export type MentionAgent = { id: string; name: string; role: string; color: string };
export type MentionMember = { profileId: string; name: string; avatarUrl?: string | null };

/** AI agents offered by the @mention picker (display config only). */
export const MENTION_AGENTS: MentionAgent[] = [
  { id: 'phil', name: 'Phil', role: 'Chief of Staff AI', color: 'var(--ml-color-accent-gold)' },
];

interface MentionPopoverProps {
  filter: string;
  agents: MentionAgent[];
  members: MentionMember[];
  onPickAgent: (agentId: string) => void;
  onPickMember: (member: MentionMember) => void;
}

const rowStyle: React.CSSProperties = {
  padding: '0.6rem 1rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  cursor: 'pointer',
  borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.02))',
  transition: 'background 0.2s',
};

const sectionHeaderStyle: React.CSSProperties = {
  padding: '0.5rem 1rem',
  background: 'var(--ml-color-bg-surface, #fafafa)',
  fontSize: '0.62rem',
  fontWeight: 800,
  color: 'var(--ml-color-text-muted, #888)',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** @mention picker listing teammates first, then the AI agents. */
const MentionPopover = ({
  filter,
  agents,
  members,
  onPickAgent,
  onPickMember,
}: MentionPopoverProps) => {
  const matchedMembers = members.filter((m) => m.name.toLowerCase().includes(filter));
  const matchedAgents = agents.filter(
    (a) => a.name.toLowerCase().includes(filter) || a.role.toLowerCase().includes(filter),
  );

  if (matchedMembers.length === 0 && matchedAgents.length === 0) return null;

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
        width: '300px',
        overflow: 'hidden',
        zIndex: 100,
      }}
    >
      <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
        {matchedMembers.length > 0 && <div style={sectionHeaderStyle}>Teammates</div>}
        {matchedMembers.map((member) => (
          <div
            key={member.profileId}
            role="button"
            tabIndex={0}
            onClick={() => onPickMember(member)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onPickMember(member);
            }}
            style={rowStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.02)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            {member.avatarUrl ? (
              <img
                src={member.avatarUrl}
                alt={member.name}
                style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'rgba(212,175,55,0.14)',
                  color: '#B8860B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                }}
              >
                {member.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                }}
              >
                {member.name}
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--ml-color-text-muted, #888)',
                  fontWeight: 600,
                }}
              >
                @{firstName(member.name)}
              </div>
            </div>
          </div>
        ))}

        {matchedAgents.length > 0 && <div style={sectionHeaderStyle}>AI Agents</div>}
        {matchedAgents.map((agent) => (
          <div
            key={agent.id}
            role="button"
            tabIndex={0}
            onClick={() => onPickAgent(agent.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onPickAgent(agent.id);
            }}
            style={rowStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.02)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: `${agent.color}22`,
                color: agent.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '0.8rem',
              }}
            >
              {agent.name.charAt(0)}
            </div>
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                }}
              >
                {agent.name}
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--ml-color-text-muted, #888)',
                  fontWeight: 600,
                }}
              >
                {agent.role}
              </div>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
};

export default MentionPopover;
