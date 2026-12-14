import { useCallback, useState } from 'react';
import { uploadWorkspaceFile } from '@api';
import { DISCIPLINE_FOLDERS, DEFAULT_FOLDER_ID, type Discipline } from '@lib/disciplines';
import { MAX_WORKSPACE_FILE_SIZE, validateFile } from '@lib/uploadGuard';
import { useToast } from '@components/ui/Toast';

/**
 * Where an upload is going. `discipline: null` means Unfiled, and it is a real,
 * choosable destination rather than a failure: the dialog auto-files what it can
 * read and sends everything else here on purpose. It used to be impossible to
 * express, which is why every unrecognized file landed in Development /
 * Marketing materials by default.
 */
export interface UploadTarget {
  discipline: Discipline | null;
  folder: string | null;
}

export type UploadItemStatus = 'queued' | 'uploading' | 'saved' | 'error';

export interface BatchUploadEntry {
  file: File;
  target: UploadTarget;
}

export interface BatchUploadSummary {
  savedCount: number;
  failedCount: number;
}

/** The honest destination for a file nothing conclusive was known about. */
export const UNFILED_TARGET: UploadTarget = { discipline: null, folder: null };

export function useWorkspaceFilesUpload(nonprofitId: string, onSuccess: () => void) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // The receipt door (DR-007), handed to the upload guard.
  const toast = useToast();

  const uploadSingle = useCallback(
    async (file: File, target: UploadTarget): Promise<{ ok: boolean; error: string | null }> => {
      if (!nonprofitId) return { ok: false, error: 'Organization is required.' };
      const validation = validateFile(file, { maxSize: MAX_WORKSPACE_FILE_SIZE, toast });
      if (!validation.valid) {
        return { ok: false, error: validation.reason };
      }

      // Unfiled passes through as null, never smoothed into a default
      // discipline: a file we declined to place has to stay visibly unplaced.
      const { discipline, folder } = target;
      const folderExists =
        discipline != null &&
        folder != null &&
        DISCIPLINE_FOLDERS[discipline].some((f) => f.id === folder);
      const { error } = await uploadWorkspaceFile({
        nonprofitId,
        file,
        source: 'files_panel',
        discipline,
        folder: discipline == null ? null : folderExists ? folder : DEFAULT_FOLDER_ID,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true, error: null };
    },
    [nonprofitId, toast],
  );

  const upload = useCallback(
    async (file: File, target: UploadTarget) => {
      if (!nonprofitId) return false;
      setUploading(true);
      setUploadError(null);
      try {
        const result = await uploadSingle(file, target);
        if (!result.ok) {
          setUploadError(result.error);
          return false;
        }
        onSuccess();
        return true;
      } finally {
        setUploading(false);
      }
    },
    [nonprofitId, onSuccess, uploadSingle],
  );

  const uploadBatch = useCallback(
    async (
      entries: ReadonlyArray<BatchUploadEntry>,
      onItemStatus?: (index: number, status: UploadItemStatus, errorMessage: string | null) => void,
    ): Promise<BatchUploadSummary> => {
      if (!nonprofitId || entries.length === 0) {
        return { savedCount: 0, failedCount: entries.length };
      }
      setUploading(true);
      setUploadError(null);
      let savedCount = 0;
      let failedCount = 0;
      let firstError: string | null = null;
      try {
        for (let i = 0; i < entries.length; i += 1) {
          onItemStatus?.(i, 'uploading', null);
          const result = await uploadSingle(entries[i].file, entries[i].target);
          if (result.ok) {
            savedCount += 1;
            onItemStatus?.(i, 'saved', null);
          } else {
            failedCount += 1;
            if (!firstError && result.error) firstError = result.error;
            onItemStatus?.(i, 'error', result.error ?? 'Upload failed.');
          }
        }
        if (savedCount > 0) onSuccess();
        if (failedCount > 0 && firstError) {
          setUploadError(
            failedCount === 1
              ? firstError
              : `${failedCount} files could not be uploaded. ${firstError}`,
          );
        }
        return { savedCount, failedCount };
      } finally {
        setUploading(false);
      }
    },
    [nonprofitId, onSuccess, uploadSingle],
  );

  return {
    upload,
    uploadBatch,
    uploading,
    uploadError,
    clearUploadError: () => setUploadError(null),
  };
}
