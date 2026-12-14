import React, { type ReactNode, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { PhilConversationSummary } from '../../types';

type SidebarArchivedConversationSectionProps = {
  archivedTotalCount: number;
  visibleArchived: PhilConversationSummary[];
  needleActive: boolean;
  renderRows: (rows: PhilConversationSummary[]) => ReactNode;
};

/** Collapsible archived threads with clearer counts when filtering. */
export function SidebarArchivedConversationSection({
  archivedTotalCount,
  visibleArchived,
  needleActive,
  renderRows,
}: SidebarArchivedConversationSectionProps) {
  const [open, setOpen] = useState(false);

  if (archivedTotalCount <= 0) return null;

  return (
    <div
      style={{
        flexShrink: 0,
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
        paddingTop: '0.35rem',
        marginTop: '0.15rem',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          padding: '0.2rem 0.1rem 0.35rem',
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-primary, #6b7280)',
          textAlign: 'left',
        }}
      >
        {open ? (
          <ChevronDown size={14} strokeWidth={2.5} aria-hidden />
        ) : (
          <ChevronRight size={14} strokeWidth={2.5} aria-hidden />
        )}
        Archived
        <span
          style={{
            marginLeft: 'auto',
            fontVariantNumeric: 'tabular-nums',
            opacity: 0.85,
          }}
        >
          {needleActive ? `${visibleArchived.length}/${archivedTotalCount}` : archivedTotalCount}
        </span>
      </button>
      {open ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
            paddingBottom: '0.25rem',
          }}
        >
          <div
            style={{
              fontSize: '0.6rem',
              lineHeight: 1.4,
              color: 'var(--ml-color-text-primary, #94a3b8)',
              padding: '0 0.15rem 0.2rem',
            }}
          >
            Same folders as before — open the preview to see workspace, or restore to move it back
            with your active chats.
          </div>
          {needleActive && visibleArchived.length === 0 ? (
            <div
              role="status"
              style={{
                fontSize: '0.68rem',
                color: 'var(--ml-color-text-primary, #94a3b8)',
                padding: '0.2rem 0.15rem',
              }}
            >
              No archived chats match this filter.
            </div>
          ) : (
            renderRows(visibleArchived)
          )}
        </div>
      ) : null}
    </div>
  );
}
