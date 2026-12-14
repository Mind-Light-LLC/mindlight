import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { Edit3, Loader2, MoreHorizontal } from 'lucide-react';

const iconBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--ml-color-text-primary, #9CA3AF)',
  cursor: 'pointer',
  padding: '0.15rem',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '4px',
  flexShrink: 0,
};

export type ConversationRowTrailingRailProps = {
  isAgentWorking: boolean;
  isUnread: boolean;
  relativeUpdated: string;
  isRowOwner: boolean;
  /** Hover-revealed actions (time, rename, overflow); status stays always-on. */
  showActions: boolean;
  isEditing: boolean;
  onBeginRename: () => void;
  onToggleMenu: () => void;
};

/** Status + actions on the row’s trailing edge (spinner, unread, time, rename, overflow). */
export function ConversationRowTrailingRail({
  isAgentWorking,
  isUnread,
  relativeUpdated,
  isRowOwner,
  showActions,
  isEditing,
  onBeginRename,
  onToggleMenu,
}: ConversationRowTrailingRailProps) {
  if (isEditing) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: '0.28rem',
        flexShrink: 0,
        marginLeft: 'auto',
        paddingLeft: '0.28rem',
      }}
    >
      {isAgentWorking ? (
        <span
          title="Phil is working on this chat…"
          style={{
            display: 'flex',
            flexShrink: 0,
            filter: 'drop-shadow(0 0 6px rgba(212, 175, 55, 0.35))',
          }}
        >
          <Loader2
            size={15}
            strokeWidth={2.25}
            className="spin"
            aria-hidden
            style={{
              color: 'var(--ml-color-text-primary, #8B6C2F)',
              animationDuration: '0.95s',
            }}
          />
        </span>
      ) : null}
      {isUnread ? (
        <span
          title="Phil replied since you last read this chat"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: String(neutralGlass().background),
            flexShrink: 0,
            boxShadow: '0 0 0 2px rgba(255, 252, 245, 0.95)',
            animation: 'pulse 1.6s ease-in-out infinite',
          }}
        />
      ) : null}
      {showActions && relativeUpdated ? (
        <span
          style={{
            fontSize: '0.62rem',
            color: 'var(--ml-color-text-muted, #6b6a64)',
            fontVariantNumeric: 'tabular-nums',
            minWidth: '1.25rem',
            textAlign: 'right',
          }}
        >
          {relativeUpdated}
        </span>
      ) : null}
      {showActions && isRowOwner ? (
        <button
          type="button"
          title="Rename"
          onClick={(e) => {
            e.stopPropagation();
            onBeginRename();
          }}
          style={iconBtn}
        >
          <Edit3 size={12} />
        </button>
      ) : null}
      {showActions && isRowOwner ? (
        <button
          type="button"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
          style={iconBtn}
        >
          <MoreHorizontal size={14} />
        </button>
      ) : null}
    </div>
  );
}
