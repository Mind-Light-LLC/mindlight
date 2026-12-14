import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { colors, typography } from '@styles/tokens';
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
  UNFILED_TARGET,
  type BatchUploadEntry,
  type BatchUploadSummary,
  type UploadItemStatus,
  type UploadTarget,
} from '../hooks/useWorkspaceFilesUpload';
import { classifyUpload } from '../upload/classifyUpload';
import { readCheapText } from '../upload/readCheapText';
import { BatchUploadQueue, type StagedUploadItem } from './BatchUploadQueue';
import {
  SingleStagedUploadView,
  UploadDropzoneView,
  uploadPrimaryButtonStyle,
  uploadSecondaryButtonStyle,
} from './UploadModalViews';

export interface FilesUploadModalProps {
  open: boolean;
  uploading: boolean;
  error: string | null;
  onClose: () => void;
  onUpload: (file: File, target: UploadTarget) => Promise<boolean>;
  onUploadBatch?: (
    entries: ReadonlyArray<BatchUploadEntry>,
    onItemStatus?: (index: number, status: UploadItemStatus, errorMessage: string | null) => void,
  ) => Promise<BatchUploadSummary>;
  initialFiles?: File[];
  onInitialFilesConsumed?: () => void;
}

async function buildStagedItem(file: File, seq: number): Promise<StagedUploadItem> {
  const text = await readCheapText(file);
  const classification = classifyUpload({ fileName: file.name, mimeType: file.type, text });
  return {
    id: `${file.name}-${file.size}-${seq}`,
    file,
    classification,
    target: classification.path
      ? { discipline: classification.path.discipline, folder: classification.path.folder }
      : UNFILED_TARGET,
    overridden: false,
    status: 'queued',
    errorMessage: null,
  };
}

export function FilesUploadModal({
  open,
  uploading,
  error,
  onClose,
  onUpload,
  onUploadBatch,
  initialFiles,
  onInitialFilesConsumed,
}: FilesUploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const [items, setItems] = useState<StagedUploadItem[]>([]);
  const [busy, setBusy] = useState(false);

  const inFlight = uploading || busy;
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('workspaceDialog');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, !inFlight);
  useFocusTrap(open, dialogRef);

  const reset = useCallback(() => setItems([]), []);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const stageFiles = useCallback(async (incoming: File[], mode: 'replace' | 'append') => {
    if (incoming.length === 0) return;
    const built = await Promise.all(
      incoming.map((file) => {
        seqRef.current += 1;
        return buildStagedItem(file, seqRef.current);
      }),
    );
    setItems((prev) => (mode === 'append' ? [...prev, ...built] : built));
  }, []);

  useEffect(() => {
    if (!open || !initialFiles || initialFiles.length === 0) return;
    void stageFiles(initialFiles, 'replace');
    onInitialFilesConsumed?.();
  }, [open, initialFiles, onInitialFilesConsumed, stageFiles]);

  const updateTarget = useCallback((id: string, next: UploadTarget) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, target: next, overridden: true } : item)),
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setItemStatus = useCallback(
    (id: string, status: UploadItemStatus, errorMessage: string | null = null) => {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status, errorMessage } : item)),
      );
    },
    [],
  );

  const confirm = useCallback(async () => {
    if (items.length === 0 || inFlight) return;
    const actionable = items.filter((item) => item.status !== 'saved');
    if (actionable.length === 0) {
      reset();
      onClose();
      return;
    }

    setBusy(true);
    try {
      if (items.length > 1 && onUploadBatch) {
        const result = await onUploadBatch(
          actionable.map((item) => ({ file: item.file, target: item.target })),
          (idx, status, errMsg) => {
            const targetItem = actionable[idx];
            if (targetItem) setItemStatus(targetItem.id, status, errMsg);
          },
        );
        if (result.failedCount === 0) {
          reset();
          onClose();
        }
        return;
      }

      let failedCount = 0;
      for (const item of actionable) {
        setItemStatus(item.id, 'uploading');
        const ok = await onUpload(item.file, item.target);
        if (ok) setItemStatus(item.id, 'saved');
        else {
          failedCount += 1;
          setItemStatus(item.id, 'error', 'Upload failed.');
        }
      }
      if (failedCount === 0) {
        reset();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }, [items, inFlight, onUpload, onUploadBatch, onClose, reset, setItemStatus]);

  if (!open || typeof document === 'undefined') return null;

  const single = items.length === 1 ? items[0] : null;
  const actionableCount = items.filter((item) => item.status !== 'saved').length;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        data-testid="files-upload-modal"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(15, 23, 42, 0.45)',
          display: 'grid',
          placeItems: 'center',
          padding: '1rem',
        }}
        onClick={(e) => e.target === e.currentTarget && !inFlight && onClose()}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Upload file"
          tabIndex={-1}
          style={{
            width: items.length > 1 ? 'min(540px, 100%)' : 'min(460px, 100%)',
            background: 'var(--ml-color-surface-elevated, #ffffff)',
            color: 'var(--ml-color-text-primary, #1a1a17)',
            borderRadius: 16,
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            boxShadow: '0 24px 48px rgba(15, 23, 42, 0.18)',
            outline: 'none',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontFamily: typography.family, fontSize: typography.md }}>
              {items.length > 1 ? `Upload ${items.length} files` : 'Upload file'}
            </h3>
            <button type="button" aria-label="Close upload" onClick={onClose} disabled={inFlight}>
              <X size={18} />
            </button>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            aria-label="Choose a file to upload"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              void stageFiles(picked, items.length > 0 ? 'append' : 'replace');
              e.target.value = '';
            }}
          />

          {single ? (
            <SingleStagedUploadView
              item={single}
              inFlight={inFlight}
              onReset={reset}
              onAddMore={() => inputRef.current?.click()}
              onUpdateTarget={(next) => updateTarget(single.id, next)}
              onConfirm={() => void confirm()}
            />
          ) : items.length > 1 ? (
            <>
              <p style={{ margin: 0, fontSize: typography.xs, color: colors.textMuted }}>
                Each file was auto-classified. Click any destination badge to adjust before
                uploading.
              </p>
              <BatchUploadQueue
                items={items}
                uploading={inFlight}
                onUpdateTarget={updateTarget}
                onRemoveItem={removeItem}
              />
              <div
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  justifyContent: 'flex-end',
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  onClick={reset}
                  disabled={inFlight}
                  style={uploadSecondaryButtonStyle}
                >
                  Clear batch
                </button>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={inFlight}
                  style={uploadSecondaryButtonStyle}
                >
                  Add more files
                </button>
                <button
                  type="button"
                  onClick={() => void confirm()}
                  disabled={inFlight || actionableCount === 0}
                  style={{ ...uploadPrimaryButtonStyle, cursor: inFlight ? 'wait' : 'pointer' }}
                >
                  {inFlight
                    ? 'Uploading...'
                    : `Upload ${actionableCount} ${actionableCount === 1 ? 'file' : 'files'}`}
                </button>
              </div>
            </>
          ) : (
            <UploadDropzoneView
              onFilesDropped={(dropped) => void stageFiles(dropped, 'replace')}
              onChooseClick={() => inputRef.current?.click()}
            />
          )}

          {error ? (
            <p role="alert" style={{ margin: 0, color: '#b91c1c', fontSize: typography.xs }}>
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
