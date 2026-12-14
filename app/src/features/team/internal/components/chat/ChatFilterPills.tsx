import React from 'react';
import { Activity, MessageSquare, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { TEAM_CHAT_FILTERS, type TeamChatFilter } from '../../../utils/teamChatFilter';

const FILTER_ICONS: Record<TeamChatFilter, LucideIcon> = {
  all: MessageSquare,
  team: Users,
  phil: Sparkles,
  activity: Activity,
};

interface ChatFilterPillsProps {
  filter: TeamChatFilter;
  onFilterChange: (filter: TeamChatFilter) => void;
}

/** Segmented lens over the channel timeline: All / Team / Phil / Activity. */
const ChatFilterPills = ({ filter, onFilterChange }: ChatFilterPillsProps) => (
  <div
    role="tablist"
    aria-label="Filter messages"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.2rem',
      background: 'rgba(0,0,0,0.045)',
      borderRadius: 999,
      padding: '0.2rem',
    }}
  >
    {TEAM_CHAT_FILTERS.map(({ key, label }) => {
      const Icon = FILTER_ICONS[key];
      const active = filter === key;
      const philAccent = key === 'phil';
      const activeColor = philAccent ? '#B8860B' : 'var(--team-accent, #6366f1)';
      return (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onFilterChange(key)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            border: 'none',
            borderRadius: 999,
            padding: '0.3rem 0.7rem',
            fontSize: '0.7rem',
            fontWeight: 700,
            cursor: 'pointer',
            background: active ? 'var(--ml-color-surface-card, #fff)' : 'transparent',
            color: active ? activeColor : 'var(--ml-color-text-muted, #888)',
            boxShadow: active ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
            transition: 'background 0.15s ease, color 0.15s ease',
          }}
        >
          <Icon size={12} />
          {label}
        </button>
      );
    })}
  </div>
);

export default ChatFilterPills;
