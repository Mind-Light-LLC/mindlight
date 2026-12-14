import React, { useEffect, useId, useRef, useState } from 'react';
import { Info, Lock, MessageSquare, Users } from 'lucide-react';
import { glass, zIndex } from '@styles/tokens';
import { formatChannelLabel } from '../../../utils/formatChannelLabel';
import ChatFilterPills from './ChatFilterPills';
import { ChatPhilAside } from './ChatPhilAside';
import type { TeamChatFilter } from '../../../utils/teamChatFilter';

interface GeneralChatHeaderProps {
  title: string;
  isDm: boolean;
  memberCount: number;
  unreadCount: number;
  dmStatus?: string;
  onToggleMembers?: () => void;
  showMembersToggle?: boolean;
  filter?: TeamChatFilter;
  onFilterChange?: (filter: TeamChatFilter) => void;
  baseSurface?: boolean;
}

const badgeStyle: React.CSSProperties = {
  background: 'var(--team-accent, #6366f1)',
  color: '#fff',
  padding: '0.1rem 0.45rem',
  borderRadius: '10px',
  fontSize: '0.65rem',
  fontWeight: '800',
  minWidth: '1.1rem',
  textAlign: 'center',
};

const ENCRYPTED_TITLE =
  'Messages are stored encrypted, so the database does not show their text. The key is made from your organization id, which is not a secret, so Mind Light can read them. This is not end-to-end encryption.';

const GeneralChatHeader = ({
  title,
  isDm,
  memberCount,
  unreadCount,
  dmStatus,
  onToggleMembers,
  showMembersToggle = false,
  filter,
  onFilterChange,
  baseSurface = false,
}: GeneralChatHeaderProps) => {
  const displayTitle = formatChannelLabel(title, isDm);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoWrapRef = useRef<HTMLDivElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!infoOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      const focusWasInside =
        infoWrapRef.current !== null &&
        document.activeElement instanceof Node &&
        infoWrapRef.current.contains(document.activeElement);
      setInfoOpen(false);
      if (focusWasInside) {
        toggleBtnRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && infoWrapRef.current && !infoWrapRef.current.contains(target)) {
        setInfoOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [infoOpen]);

  const headerStyle: React.CSSProperties = baseSurface
    ? {
        padding: '0.85rem 1.25rem',
        borderBottom: '1px solid var(--ml-color-border-subtle)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.75rem',
        background: 'var(--ml-color-bg-surface)',
        borderRadius: 0,
        flexShrink: 0,
        position: 'relative',
        zIndex: zIndex.dropdown,
      }
    : {
        padding: '0.85rem 1.25rem',
        borderBottom: glass.surface.border,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.75rem',
        background: glass.surface.bg,
        backdropFilter: glass.surface.blur,
        WebkitBackdropFilter: glass.surface.blur,
        flexShrink: 0,
        position: 'relative',
        zIndex: zIndex.dropdown,
      };

  return (
    <div style={headerStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'rgba(99, 102, 241, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MessageSquare size={18} color="var(--team-accent, #6366f1)" aria-hidden />
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '1rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            }}
          >
            {displayTitle}
            {unreadCount > 0 && <span style={badgeStyle}>{unreadCount}</span>}
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #888)',
              marginTop: '0.15rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            {isDm ? (
              <>
                <div
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background:
                      dmStatus === 'active'
                        ? 'var(--ml-color-success)'
                        : 'var(--ml-color-text-muted)',
                  }}
                />
                {dmStatus === 'active' ? 'Active' : 'Offline'}
              </>
            ) : (
              <>
                <Users size={12} aria-hidden />
                {memberCount} team {memberCount === 1 ? 'member' : 'members'}
              </>
            )}
            <span style={{ margin: '0 0.15rem', color: 'var(--ml-color-border-subtle)' }}>·</span>
            <Lock size={10} color="var(--ml-color-success)" aria-hidden />
            <span
              title={ENCRYPTED_TITLE}
              style={{ color: 'var(--ml-color-success)', fontWeight: '600' }}
            >
              Encrypted
            </span>
          </div>
        </div>
      </div>

      <div
        data-testid="team-chat-header-actions"
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}
      >
        {filter && onFilterChange && (
          <ChatFilterPills filter={filter} onFilterChange={onFilterChange} />
        )}
        {showMembersToggle && onToggleMembers && (
          <button
            type="button"
            onClick={onToggleMembers}
            style={{
              background: 'rgba(99, 102, 241, 0.08)',
              border: '1px solid rgba(99, 102, 241, 0.18)',
              borderRadius: '10px',
              padding: '0.45rem 0.85rem',
              cursor: 'pointer',
              color: 'var(--team-accent, #6366f1)',
              fontSize: '0.75rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <Users size={14} aria-hidden />
            Team
          </button>
        )}
        <div ref={infoWrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
          <button
            ref={toggleBtnRef}
            type="button"
            aria-label="Room encryption and Phil"
            title="Room encryption and Phil"
            aria-expanded={infoOpen}
            aria-controls={infoOpen ? popoverId : undefined}
            data-testid="team-chat-info-toggle"
            onClick={() => setInfoOpen((prev) => !prev)}
            style={{
              width: '44px',
              height: '44px',
              minWidth: '44px',
              minHeight: '44px',
              margin: '-4px 0',
              padding: 0,
              background: 'transparent',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: infoOpen ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
            }}
          >
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: infoOpen ? 'var(--ml-color-bg-elevated)' : 'transparent',
                border: infoOpen
                  ? '1px solid var(--ml-color-border-strong)'
                  : '1px solid var(--ml-color-border-subtle)',
              }}
            >
              <Info size={15} aria-hidden />
            </span>
          </button>
          {infoOpen && (
            <div
              id={popoverId}
              style={{
                position: 'absolute',
                top: 'calc(100% + 0.4rem)',
                right: 0,
                zIndex: zIndex.sticky,
              }}
            >
              <ChatPhilAside />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GeneralChatHeader;
