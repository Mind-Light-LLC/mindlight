import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import type { WorkspaceContextEntry } from '@lib/workspaceContexts';

/**
 * Shared workspace context switcher: shows the active context (initials
 * avatar + name) and, when the identity holds more than one context, a
 * dropdown listing the others plus "Create or join an organization".
 * Presentational only: no data fetching, navigation is injected.
 */
export interface WorkspaceContextSwitcherProps {
  activeContextId: string;
  /** All contexts including the active entry. */
  contexts: WorkspaceContextEntry[];
  createOrJoinHref: string;
  onNavigate: (href: string) => void;
}

const AVATAR_STYLE: React.CSSProperties = {
  width: '28px',
  height: '28px',
  borderRadius: '8px',
  background: 'rgba(212, 175, 55, 0.18)',
  border: '1px solid rgba(212, 175, 55, 0.35)',
  color: '#D4AF37',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.04em',
  flexShrink: 0,
};

const LABEL_STYLE: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontFamily: 'Manrope, sans-serif',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: '#F5EFE0',
  textAlign: 'left',
};

const BLOCK_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.6rem',
  width: '100%',
  padding: '0.55rem 0.65rem',
  borderRadius: '12px',
  border: '1px solid rgba(255, 255, 255, 0.08)',
  background: 'rgba(255, 255, 255, 0.03)',
};

const MENU_ITEM_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.6rem',
  width: '100%',
  padding: '0.55rem 0.65rem',
  borderRadius: '10px',
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  textAlign: 'left',
};

const WorkspaceContextSwitcher = ({
  activeContextId,
  contexts,
  createOrJoinHref,
  onNavigate,
}: WorkspaceContextSwitcherProps) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const activeContext = contexts.find((entry) => entry.id === activeContextId) ?? contexts[0];
  const otherContexts = contexts.filter((entry) => entry.id !== activeContext?.id);
  const hasMenu = contexts.length > 1;

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!activeContext) return null;

  if (!hasMenu) {
    return (
      <div style={BLOCK_STYLE}>
        <span aria-hidden="true" style={AVATAR_STYLE}>
          {activeContext.initials}
        </span>
        <span style={LABEL_STYLE}>{activeContext.label}</span>
      </div>
    );
  }

  const selectContext = (href: string) => {
    setOpen(false);
    onNavigate(href);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Switch context, current: ${activeContext.label}`}
        onClick={() => setOpen((prev) => !prev)}
        style={{ ...BLOCK_STYLE, cursor: 'pointer' }}
      >
        <span aria-hidden="true" style={AVATAR_STYLE}>
          {activeContext.initials}
        </span>
        <span style={LABEL_STYLE}>{activeContext.label}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          style={{
            color: '#999',
            flexShrink: 0,
            transition: 'transform 0.2s ease',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          }}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Workspace contexts"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            zIndex: 50,
            padding: '0.4rem',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            background: 'rgba(10, 10, 14, 0.97)',
            boxShadow: '0 12px 40px rgba(0, 0, 0, 0.5)',
          }}
        >
          {otherContexts.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="menuitem"
              onClick={() => selectContext(entry.href)}
              style={MENU_ITEM_STYLE}
            >
              <span aria-hidden="true" style={AVATAR_STYLE}>
                {entry.initials}
              </span>
              <span style={LABEL_STYLE}>{entry.label}</span>
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => selectContext(createOrJoinHref)}
            style={{
              ...MENU_ITEM_STYLE,
              borderTop: otherContexts.length > 0 ? '1px solid rgba(255, 255, 255, 0.08)' : 'none',
              borderRadius: otherContexts.length > 0 ? '0 0 10px 10px' : '10px',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                ...AVATAR_STYLE,
                background: 'transparent',
                border: '1px dashed #555',
                color: '#999',
              }}
            >
              <Plus size={14} />
            </span>
            <span style={{ ...LABEL_STYLE, color: '#bbb', fontWeight: 600 }}>
              Create or join an organization
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default WorkspaceContextSwitcher;
