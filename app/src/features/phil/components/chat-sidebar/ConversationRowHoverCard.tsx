import { neutralGlass } from '@styles/accentGlass';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, FolderOpen, GitBranch, Pin } from 'lucide-react';
import type { PhilConversationSummary } from '../../types';
import { ArchiveHoverConfirmBar } from './ArchiveHoverConfirmBar';
import {
  readSkipArchiveConfirmPref,
  writeSkipArchiveConfirmPref,
} from './sidebarArchiveConfirmStorage';
import { resolveConversationSidebarTitle } from '../../utils/conversationDisplayTitle';
import {
  formatPhilConversationPreviewSnippet,
  formatPhilModeKeyForSidebar,
} from '../../utils/philSidebarPreview';
import { formatSidebarAbsoluteDateTime } from './chatSidebarUtils';
import { computeConversationHoverCardPlacement } from './conversationHoverCardPlacement';

const Z_INDEX = 11990;

type ConversationRowHoverCardProps = {
  open: boolean;
  rowRef: React.RefObject<HTMLElement | null>;
  conversation: PhilConversationSummary;
  relativeUpdated: string;
  isRowOwner: boolean;
  pinned: boolean;
  /** When set, primary action is one-click restore (no archive confirm). */
  isArchived?: boolean;
  onTogglePin: () => void;
  /** Called after inline archive confirm (or when “don’t ask again” skips confirm). */
  onArchiveAfterConfirm: () => void;
  /** One-click restore from archived sidebar section. */
  onRestore: () => void;
  onCardPointerEnter: () => void;
  onCardPointerLeave: () => void;
  onDismiss: () => void;
};

export function ConversationRowHoverCard({
  open,
  rowRef,
  conversation,
  relativeUpdated,
  isRowOwner,
  pinned,
  isArchived = false,
  onTogglePin,
  onArchiveAfterConfirm,
  onRestore,
  onCardPointerEnter,
  onCardPointerLeave,
  onDismiss,
}: ConversationRowHoverCardProps) {
  const [mounted, setMounted] = useState(false);
  const [placement, setPlacement] = useState({ top: 0, left: 0, width: 300 });
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) setArchiveConfirmOpen(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !rowRef.current) return undefined;
    const place = () => {
      const row = rowRef.current;
      if (!row) return;
      const rect = row.getBoundingClientRect();
      const rail = row.closest('[data-phil-chat-sidebar-scroll]') as HTMLElement | null;
      const sidebarRect = rail?.getBoundingClientRect() ?? null;
      const h = cardRef.current?.offsetHeight ?? 140;
      setPlacement(
        computeConversationHoverCardPlacement({
          rowRect: rect,
          sidebarRect,
          cardHeightEstimate: h,
        }),
      );
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
    };
  }, [
    open,
    rowRef,
    conversation.id,
    conversation.preview,
    conversation.title,
    conversation.workflowTraceLabels,
    archiveConfirmOpen,
    isArchived,
  ]);

  useEffect(() => {
    if (!open) return undefined;
    const onScroll = () => onDismiss();
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [open, onDismiss]);

  if (!open || !mounted || typeof document === 'undefined') return null;

  const folder = String(conversation.workspaceLabel ?? '').trim();
  const previewRaw = String(conversation.preview ?? '').trim();
  const preview = formatPhilConversationPreviewSnippet(previewRaw);
  const branch = String(conversation.branchLabel ?? '').trim();
  const modeLabel = formatPhilModeKeyForSidebar(conversation.modeKey ?? null);
  const trace =
    Array.isArray(conversation.workflowTraceLabels) && conversation.workflowTraceLabels.length > 0
      ? conversation.workflowTraceLabels
      : [];
  const absoluteUpdated = formatSidebarAbsoluteDateTime(conversation.date ?? null);
  const relativeLabel =
    relativeUpdated && /^\d+[mhd]$/.test(relativeUpdated.trim())
      ? `Updated ${relativeUpdated.trim()} ago`
      : relativeUpdated === 'now'
        ? 'Updated now'
        : relativeUpdated
          ? `Updated ${relativeUpdated}`
          : '';

  const card = (
    <div
      ref={cardRef}
      role="tooltip"
      data-phil-conversation-hover-root="true"
      onPointerEnter={onCardPointerEnter}
      onPointerLeave={onCardPointerLeave}
      style={{
        position: 'fixed',
        top: placement.top,
        left: placement.left,
        width: placement.width,
        zIndex: Z_INDEX,
        padding: '0.65rem 0.7rem',
        borderRadius: '10px',
        border: '1px solid rgba(15, 23, 42, 0.06)',
        background: String(neutralGlass().background),
        boxShadow: '0 6px 16px rgba(15, 23, 42, 0.07)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: '0.78rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, #111827)',
              lineHeight: 1.35,
              wordBreak: 'break-word',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {resolveConversationSidebarTitle(conversation)}
          </div>
          {isArchived ? (
            <div
              style={{
                marginTop: '0.35rem',
                display: 'inline-block',
                fontSize: '0.58rem',
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--ml-color-text-primary, #78716c)',
                background: 'rgba(120, 113, 108, 0.12)',
                padding: '0.15rem 0.35rem',
                borderRadius: '4px',
              }}
            >
              Archived
            </div>
          ) : null}
          {relativeUpdated ? (
            <div
              style={{
                marginTop: '0.25rem',
                fontSize: '0.62rem',
                color: 'var(--ml-color-text-primary, #6b7280)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {absoluteUpdated ? (
                <>
                  <span style={{ display: 'block' }}>{absoluteUpdated}</span>
                  <span style={{ display: 'block', marginTop: 2, opacity: 0.92 }}>
                    {relativeLabel}
                  </span>
                </>
              ) : (
                <>{relativeLabel}</>
              )}
            </div>
          ) : absoluteUpdated ? (
            <div
              style={{
                marginTop: '0.25rem',
                fontSize: '0.62rem',
                color: 'var(--ml-color-text-primary, #6b7280)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {absoluteUpdated}
            </div>
          ) : null}
        </div>
        {isRowOwner ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.15rem',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              aria-label={pinned ? 'Unpin chat' : 'Pin chat'}
              title={pinned ? 'Unpin' : 'Pin'}
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin();
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: pinned
                  ? 'var(--ml-color-text-primary, #8B6C2F)'
                  : 'var(--ml-color-text-primary, #9CA3AF)',
                cursor: 'pointer',
                padding: '0.25rem',
                borderRadius: '6px',
                display: 'flex',
              }}
            >
              <Pin
                size={15}
                strokeWidth={2}
                fill={pinned ? 'var(--ml-color-text-primary, #8B6C2F)' : 'none'}
              />
            </button>
            <button
              type="button"
              aria-label={isArchived ? 'Restore chat to sidebar' : 'Archive chat'}
              title={isArchived ? 'Restore' : 'Archive'}
              aria-expanded={!isArchived ? archiveConfirmOpen : undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (isArchived) {
                  onRestore();
                  return;
                }
                if (readSkipArchiveConfirmPref()) {
                  onArchiveAfterConfirm();
                  return;
                }
                if (archiveConfirmOpen) {
                  setArchiveConfirmOpen(false);
                  return;
                }
                setArchiveConfirmOpen(true);
              }}
              style={{
                background:
                  !isArchived && archiveConfirmOpen ? 'rgba(212, 175, 55, 0.14)' : 'transparent',
                border: 'none',
                color:
                  !isArchived && archiveConfirmOpen
                    ? 'var(--ml-color-text-primary, #8B6C2F)'
                    : 'var(--ml-color-text-primary, #9CA3AF)',
                cursor: 'pointer',
                padding: '0.25rem',
                borderRadius: '6px',
                display: 'flex',
              }}
            >
              {isArchived ? (
                <ArchiveRestore size={15} strokeWidth={2} />
              ) : (
                <Archive size={15} strokeWidth={2} />
              )}
            </button>
          </div>
        ) : null}
      </div>

      {isRowOwner && !isArchived && archiveConfirmOpen ? (
        <ArchiveHoverConfirmBar
          onCancel={() => setArchiveConfirmOpen(false)}
          onConfirm={({ dontAskAgain }) => {
            writeSkipArchiveConfirmPref(dontAskAgain);
            setArchiveConfirmOpen(false);
            onArchiveAfterConfirm();
          }}
        />
      ) : null}

      <div style={{ marginTop: '0.55rem', display: 'grid', gap: '0.35rem' }}>
        {modeLabel || trace.length > 0 ? (
          <div
            style={{
              fontSize: '0.64rem',
              color: 'var(--ml-color-text-muted, #374151)',
              lineHeight: 1.35,
            }}
          >
            {modeLabel ? (
              <span
                style={{
                  fontWeight: 600,
                  color: 'var(--ml-color-text-primary, #111827)',
                }}
              >
                Workspace · {modeLabel}
              </span>
            ) : null}
            {trace.length > 0 ? (
              <span
                style={{
                  display: 'block',
                  marginTop: modeLabel ? 3 : 0,
                  color: 'var(--ml-color-text-primary, #6b7280)',
                }}
              >
                Workflows · {trace.join(' · ')}
              </span>
            ) : null}
          </div>
        ) : null}
        {folder ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.65rem',
              color: 'var(--ml-color-text-primary, #6b7280)',
              minWidth: 0,
            }}
          >
            <FolderOpen size={13} strokeWidth={2} style={{ flexShrink: 0 }} aria-hidden />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {folder}
            </span>
          </div>
        ) : null}
        {branch ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.65rem',
              color: 'var(--ml-color-text-primary, #6b7280)',
              minWidth: 0,
            }}
          >
            <GitBranch size={13} strokeWidth={2} style={{ flexShrink: 0 }} aria-hidden />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {branch}
            </span>
          </div>
        ) : null}
      </div>

      {preview ? (
        <p
          style={{
            margin: '0.45rem 0 0',
            fontSize: '0.68rem',
            lineHeight: 1.45,
            color: 'var(--ml-color-text-primary, #4b5563)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {preview}
        </p>
      ) : null}
    </div>
  );

  return createPortal(card, document.body);
}
