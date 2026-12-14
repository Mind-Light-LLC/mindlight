import React, { useCallback, useRef } from 'react';
import { Upload } from 'lucide-react';
import NofoDocumentCard from './NofoDocumentCard';
import { GRANTS_ACCENT, GRANT_WORKSPACE_TOKENS as T, URGENT } from '../grantWorkspaceTokens';

import type { IntakeStatus, UploadedNofoDocument } from '../../types/intake';

export interface NofoUploadBarProps {
  status: IntakeStatus;
  error: { message: string } | null;
  /** The last NOFO that landed, if any. Replaces the dropzone when present. */
  document: UploadedNofoDocument | null;
  isBusy: boolean;
  onFiles: (files: FileList | null) => void;
  onClearDocument: () => void;
  /** Opens the grant workspace for the application the upload created. */
  onOpenApplication?: (applicationId: string) => void;
}

/**
 * The hero dropzone for a nonprofit's first grant.
 *
 * PRESENTATIONAL SINCE 2026-08-25. This used to own `useGrantNofoIntake`
 * itself, which meant the full intake pipeline was reachable only through this
 * one component, and this component renders only on a confirmed-empty board.
 * The Add-grant door could not share the intake even in principle, so it grew a
 * thinner second copy. Ownership moved up to `GrantIntakeDoor` via
 * `useNofoIntakeRun`; this renders the invitation and the landed document, and
 * hands files upward.
 */
const NofoUploadBar: React.FC<NofoUploadBarProps> = ({
  status,
  error,
  document,
  isBusy,
  onFiles,
  onClearDocument,
  onOpenApplication,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openPicker = useCallback(() => {
    if (!isBusy) fileInputRef.current?.click();
  }, [isBusy]);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (isBusy) return;
      onFiles(e.dataTransfer.files);
    },
    [onFiles, isBusy],
  );

  // Once a document has landed the card replaces the dropzone, so the tab shows
  // what was uploaded rather than an invitation to upload something already there.
  const showDropzone = document === null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      {showDropzone ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload your NOFO or RFP"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') openPicker();
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.65rem',
            padding: '0.85rem 1.25rem',
            borderRadius: '0.85rem',
            border: `1.5px dashed ${GRANTS_ACCENT}`,
            background: `linear-gradient(135deg, ${GRANTS_ACCENT}14 0%, ${GRANTS_ACCENT}08 100%)`,
            cursor: isBusy ? 'wait' : 'pointer',
            fontFamily: T.font,
          }}
        >
          <Upload size={18} color={GRANTS_ACCENT} aria-hidden />
          <span style={{ fontSize: '0.92rem', fontWeight: 600, color: GRANTS_ACCENT }}>
            Upload your NOFO or RFP
          </span>
          <span style={{ fontSize: '0.78rem', color: T.muted, fontWeight: 600 }}>
            Eligibility check, timeline, and workspace included
          </span>
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        style={{ display: 'none' }}
        onChange={(e) => {
          onFiles(e.target.files);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        aria-hidden
      />

      {document && !isBusy ? (
        <NofoDocumentCard
          document={document}
          onOpenWorkspace={(applicationId) => onOpenApplication?.(applicationId)}
          onReplace={openPicker}
          onDismiss={onClearDocument}
          busy={isBusy}
        />
      ) : null}

      {status === 'error' && error ? (
        <div role="alert" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: URGENT }}>{error.message}</span>
          <button
            type="button"
            onClick={openPicker}
            style={{
              padding: '0.25rem 0.6rem',
              borderRadius: '0.4rem',
              border: `1px solid ${T.borderSubtle}`,
              background: T.card,
              fontSize: '0.72rem',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default NofoUploadBar;
