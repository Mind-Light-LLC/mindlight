import React, { useState } from 'react';
import { DISCIPLINE_LABEL } from '@lib/disciplines';
import { MAX_WORKSPACE_FILE_SIZE, formatFileSize } from '@lib/uploadGuard';
import { colors, typography } from '@styles/tokens';
import { UNFILED_LABEL } from '../finder/finderModel';
import type { UploadTarget } from '../hooks/useWorkspaceFilesUpload';
import { explainClassification } from '../upload/classifyUpload';
import {
  UploadStatusPill,
  uploadDestinationLabel,
  type StagedUploadItem,
} from './BatchUploadQueue';
import { UploadDestinationFields } from './UploadDestinationFields';

export const uploadPrimaryButtonStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  borderRadius: 8,
  border: 'none',
  background: colors.textPrimary,
  color: '#fff',
  fontWeight: 700,
  cursor: 'pointer',
};

export const uploadSecondaryButtonStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  borderRadius: 8,
  border: `1px solid ${colors.overlay10}`,
  background: 'transparent',
  fontWeight: 600,
  cursor: 'pointer',
};

export function SingleStagedUploadView({
  item,
  inFlight,
  onReset,
  onAddMore,
  onUpdateTarget,
  onConfirm,
}: {
  item: StagedUploadItem;
  inFlight: boolean;
  onReset: () => void;
  onAddMore: () => void;
  onUpdateTarget: (next: UploadTarget) => void;
  onConfirm: () => void;
}) {
  const proposed = item.classification.path
    ? `${DISCIPLINE_LABEL[item.classification.path.discipline]} / ${item.classification.path.folderLabel}`
    : UNFILED_LABEL;

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <p
          data-testid="staged-file-name"
          style={{ margin: 0, fontSize: typography.sm, fontWeight: 700 }}
        >
          {item.file.name}
        </p>
        <UploadStatusPill status={item.status} />
      </div>
      <p
        data-testid="upload-classification"
        style={{ margin: 0, fontSize: typography.xs, color: colors.textMuted }}
      >
        {item.overridden
          ? `You moved this to ${uploadDestinationLabel(item.target)}. That is where it will be saved.`
          : `Filing under ${proposed}. ${explainClassification(item.classification)}`}
      </p>

      <UploadDestinationFields target={item.target} disabled={inFlight} onChange={onUpdateTarget} />

      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={onReset}
          disabled={inFlight}
          style={uploadSecondaryButtonStyle}
        >
          Pick a different file
        </button>
        <button
          type="button"
          onClick={onAddMore}
          disabled={inFlight}
          style={uploadSecondaryButtonStyle}
        >
          Add more files
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={inFlight}
          style={{ ...uploadPrimaryButtonStyle, cursor: inFlight ? 'wait' : 'pointer' }}
        >
          {inFlight ? 'Uploading...' : `Upload to ${uploadDestinationLabel(item.target)}`}
        </button>
      </div>
    </>
  );
}

export function UploadDropzoneView({
  onFilesDropped,
  onChooseClick,
}: {
  onFilesDropped: (files: File[]) => void;
  onChooseClick: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      data-testid="files-upload-dropzone"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onFilesDropped(Array.from(e.dataTransfer.files ?? []));
      }}
      style={{
        border: `2px dashed ${dragOver ? colors.textPrimary : colors.overlay10}`,
        borderRadius: 12,
        padding: '1.25rem',
        textAlign: 'center',
        background: dragOver ? 'rgba(15, 23, 42, 0.04)' : 'transparent',
      }}
    >
      <p style={{ margin: '0 0 0.5rem', fontSize: typography.sm, color: colors.textSecondary }}>
        Drag one or more files here or choose from your device. We will suggest where each one goes.
      </p>
      <p style={{ margin: '0 0 0.75rem', fontSize: typography.xxs, color: colors.textMuted }}>
        PDFs, images, spreadsheets, and office documents up to{' '}
        {formatFileSize(MAX_WORKSPACE_FILE_SIZE)} each.
      </p>
      <button type="button" onClick={onChooseClick} style={uploadPrimaryButtonStyle}>
        Choose file
      </button>
    </div>
  );
}
