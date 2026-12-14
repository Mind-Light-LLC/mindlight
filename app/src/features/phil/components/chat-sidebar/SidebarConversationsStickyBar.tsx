import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { Search } from 'lucide-react';

type SidebarConversationsStickyBarProps = {
  filter: string;
  onFilterChange: (value: string) => void;
};

/** Sticky filter row above the conversation list. Primary “New conversation” stays outside this panel in Phil sidebar chrome. */
export function SidebarConversationsStickyBar({
  filter,
  onFilterChange,
}: SidebarConversationsStickyBarProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        paddingBottom: '0.15rem',
        marginBottom: '0.1rem',
        borderBottom: '1px solid rgba(15, 23, 42, 0.05)',
      }}
    >
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          borderRadius: '8px',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          background: String(neutralGlass().background),
          padding: '0.32rem 0.45rem',
        }}
      >
        <Search
          size={14}
          strokeWidth={2.1}
          aria-hidden
          style={{ color: 'var(--ml-color-text-primary, #9ca3af)', flexShrink: 0 }}
        />
        <input
          type="search"
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          placeholder="Filter chats…"
          aria-label="Filter conversations"
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            background: 'transparent',
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-primary, #1a1a17)',
            outline: 'none',
            fontFamily: 'inherit',
          }}
        />
      </label>
    </div>
  );
}
