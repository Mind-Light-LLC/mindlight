import React, { Suspense, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import type { LibraryItem } from '@api';
import { formatFileSize } from '@lib/uploadGuard';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { radius, typography } from '@styles/tokens';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import {
  canInlinePreview,
  FileKindIcon,
  mimeKind,
  officeTextPreviewKind,
} from '../utils/fileMimeIcons';
import { formatLibraryDate, KIND_LABEL } from '../utils/filesFormatters';
import { isSyncedGoogleWorkspaceItem, SyncedKnowledgePreview } from './SyncedKnowledgePreview';

const OfficeTextPreview = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- lazy chunk keeps xlsx parser out of eager route bundles
    import('./OfficeTextPreview'),
);

export interface FilePreviewModalProps {
  item: LibraryItem | null;
  onClose: () => void;
  onDownload: (item: LibraryItem) => void;
  /** Follow the Files window's day/night choice. */
  night?: boolean;
  /** Organization context for reading synced Google Workspace content. */
  nonprofitId?: string;
}

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';

const actionBtnStyle: React.CSSProperties = {
  display: 'inline-grid',
  placeItems: 'center',
  width: 32,
  height: 32,
  borderRadius: 9,
  border: `1px solid ${BORDER}`,
  background: 'transparent',
  color: MUTED,
  cursor: 'pointer',
  textDecoration: 'none',
};

const fallbackBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.6rem 1.1rem',
  borderRadius: radius.pill,
  border: `1px solid ${BORDER}`,
  background: 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))',
  color: 'var(--ml-color-accent-gold, #8b6c2f)',
  fontWeight: 800,
  fontSize: typography.sm,
  cursor: 'pointer',
};
const headerBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  padding: '0.8rem 1rem',
  borderBottom: `1px solid ${BORDER}`,
};
const iconBadgeStyle: React.CSSProperties = {
  display: 'inline-grid',
  placeItems: 'center',
  width: 34,
  height: 34,
  borderRadius: 10,
  background: 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))',
  color: 'var(--ml-color-accent-gold, #8b6c2f)',
  flexShrink: 0,
};
const titleTextStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.base,
  fontWeight: 800,
  color: INK,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export function FilePreviewModal({
  item,
  onClose,
  onDownload,
  night = false,
  nonprofitId,
}: FilePreviewModalProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  // A teammate stored this link (workspace_files.public_url), so it is framed and
  // linked only as http(s): a stored javascript: URL in an iframe runs on load.
  const fileUrl = safeExternalHref(item?.url);
  const isOpen = Boolean(fileUrl);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('workspaceDialog');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  if (!item || !fileUrl) return null;
  if (typeof document === 'undefined') return null;

  const inline = canInlinePreview(item);
  const kind = mimeKind(item.mimeType, item.title);
  const officeKind = officeTextPreviewKind(item);
  const isImage = inline && kind === 'image' && Boolean(item.mimeType?.startsWith('image/'));
  const isPdf = inline && kind === 'pdf';
  const isStrictPdf = item.mimeType?.trim().toLowerCase() === 'application/pdf';
  const sizeLabel = item.fileSizeBytes ? formatFileSize(item.fileSizeBytes) : null;
  const date = formatLibraryDate(item.createdAt);
  const meta = [KIND_LABEL[item.kind], sizeLabel, date].filter(Boolean).join('  ·  ');

  const shellStyle: React.CSSProperties = fullscreen
    ? { position: 'fixed', inset: 0, borderRadius: 0, width: '100%', height: '100%' }
    : {
        position: 'relative',
        margin: 'auto',
        width: 'min(2600px, calc(100vw - 16px))',
        height: 'min(94vh, 1120px)',
        borderRadius: radius.xl,
      };

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        {...{ 'data-files-modal': night ? 'dark' : 'light' }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(6, 8, 13, 0.62)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display: 'flex',
          padding: fullscreen ? 0 : '2vh 8px',
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${item.title}`}
          tabIndex={-1}
          style={{
            ...shellStyle,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: 'var(--ml-glass-surface-bg, rgba(255, 255, 255, 0.72))',
            backdropFilter: 'blur(22px) saturate(1.3)',
            WebkitBackdropFilter: 'blur(22px) saturate(1.3)',
            border: `1px solid var(--ml-glass-surface-border, ${BORDER})`,
            boxShadow: '0 30px 80px rgba(0, 0, 0, 0.45)',
            color: INK,
            fontFamily: typography.family,
            outline: 'none',
          }}
        >
          <div style={headerBarStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
              <span style={iconBadgeStyle}>
                <FileKindIcon item={item} size={17} />
              </span>
              <div style={{ minWidth: 0 }}>
                <h3 style={titleTextStyle}>{item.title}</h3>
                {meta ? (
                  <span style={{ fontSize: typography.xs, color: MUTED, fontWeight: 600 }}>
                    {meta}
                  </span>
                ) : null}
              </div>
            </div>
            <div style={{ display: 'inline-flex', gap: '0.35rem', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Download"
                onClick={() => onDownload(item)}
                style={actionBtnStyle}
              >
                <Download size={16} aria-hidden />
              </button>
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open in new tab"
                style={actionBtnStyle}
              >
                <ExternalLink size={16} aria-hidden />
              </a>
              <button
                type="button"
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                onClick={() => setFullscreen((value) => !value)}
                style={actionBtnStyle}
              >
                {fullscreen ? (
                  <Minimize2 size={16} aria-hidden />
                ) : (
                  <Maximize2 size={16} aria-hidden />
                )}
              </button>
              <button
                type="button"
                aria-label="Close preview"
                onClick={onClose}
                style={actionBtnStyle}
              >
                <X size={16} aria-hidden />
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              background: 'var(--ml-color-bg-surface, #f6f5f1)',
              overflow: 'auto',
              display: 'flex',
              alignItems: isImage ? 'center' : 'stretch',
              justifyContent: 'center',
              padding: isImage ? '1.5rem' : 0,
            }}
          >
            {isImage ? (
              <img
                src={fileUrl}
                alt={item.title}
                style={{
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  borderRadius: radius.lg,
                  boxShadow: '0 18px 48px rgba(0, 0, 0, 0.28)',
                  background: '#fff',
                }}
              />
            ) : isPdf ? (
              <iframe
                title={item.title}
                src={fileUrl}
                sandbox={isStrictPdf ? undefined : ''}
                referrerPolicy="no-referrer"
                style={{
                  width: '100%',
                  height: '100%',
                  minHeight: fullscreen ? '100%' : '70vh',
                  border: 0,
                }}
              />
            ) : isSyncedGoogleWorkspaceItem(item, fileUrl) ? (
              <SyncedKnowledgePreview item={item} fileUrl={fileUrl} nonprofitId={nonprofitId} />
            ) : officeKind ? (
              <Suspense
                fallback={
                  <div style={{ margin: 'auto', padding: '2rem', color: MUTED }} role="status">
                    Loading document preview...
                  </div>
                }
              >
                <OfficeTextPreview
                  item={item}
                  fileUrl={fileUrl}
                  kind={officeKind}
                  onDownload={() => onDownload(item)}
                />
              </Suspense>
            ) : (
              <div
                data-testid="preview-download-fallback"
                style={{
                  margin: 'auto',
                  textAlign: 'center',
                  padding: '2.5rem 2rem',
                  maxWidth: 380,
                }}
              >
                <p style={{ fontSize: typography.base, color: MUTED, margin: '0 0 1rem' }}>
                  This file type has no inline preview. Download it to view.
                </p>
                <button type="button" onClick={() => onDownload(item)} style={fallbackBtnStyle}>
                  <Download size={15} aria-hidden />
                  Download file
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
