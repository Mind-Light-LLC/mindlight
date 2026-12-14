import React, { useCallback, useRef, useState } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { grantKbApi, uploadWorkspaceFile } from '@api';
import { GRANT_WORKSPACE_TOKENS as T, GRANTS_ACCENT } from '../grantWorkspaceTokens';
import PastGrantUploadRows, { type FileState, type TrackedFile } from './PastGrantUploadRows';

export interface PastGrantUploadProps {
  nonprofitId: string;
  uploadedBy?: string | null;
  /**
   * Called once after a batch, so the library can refetch. Fires only when answers
   * actually landed: a batch that stored files but read nothing out of them leaves
   * the library unchanged, and refetching it would just redraw the same list.
   */
  onUploaded?: () => void;
}

/** Bound so a stray multi-select cannot queue a hundred uploads. */
const MAX_BATCH = 30;

/**
 * Read one stored file into the Answer Library.
 *
 * Never throws. Extraction is the second half of an upload that already succeeded,
 * so a model timeout or an unreadable scan has to come back as "stored, could not
 * read it" rather than as a failure of the upload. Returning a count of zero with a
 * reason keeps the caller honest about what actually reached the library.
 */
async function readIntoLibrary(fileId: string): Promise<{ count: number; problem: string | null }> {
  try {
    const response = await grantKbApi.extractPastGrant({ fileId });
    if (response.error) {
      return { count: 0, problem: response.error.message ?? 'could not be read.' };
    }
    const extracted = (response.data as { extracted?: number } | null)?.extracted ?? 0;
    return {
      count: extracted,
      problem: extracted > 0 ? null : 'no question and answer pairs were found in it.',
    };
  } catch (error) {
    return { count: 0, problem: error instanceof Error ? error.message : 'could not be read.' };
  }
}

/**
 * Upload past grant applications into the Answer Library.
 *
 * MULTI-FILE by design. A nonprofit's back catalogue arrives as a folder, not as
 * one document, and making them repeat a single-file flow eleven times is how the
 * library stays empty. Files upload in sequence rather than in parallel so one
 * large PDF cannot starve the rest, and every file carries its OWN state: a batch
 * where two of five failed has to say which two.
 *
 * TWO STEPS PER FILE, and the difference between them matters. `uploadWorkspaceFile`
 * only stores the document; it does not read it. `extract_past_grant` is what reads
 * the application and writes its questions and answers into the library. Storing
 * without extracting is how the library stayed empty, so every successful upload
 * now calls extraction and the count this component reports is the number of
 * answers that actually landed, not the number of files that were filed.
 *
 * A failed extraction never fails the upload. The document is stored either way,
 * and telling somebody their file did not upload when it did sends them re-uploading
 * a file that is already there. The two failures are reported separately.
 */
const PastGrantUpload: React.FC<PastGrantUploadProps> = ({
  nonprofitId,
  uploadedBy,
  onUploaded,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [tracked, setTracked] = useState<TrackedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const runBatch = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const batch = files.slice(0, MAX_BATCH).map((file, index) => ({
        id: `${Date.now()}-${index}-${file.name}`,
        file,
      }));
      setTracked(
        batch.map((entry) => ({
          id: entry.id,
          name: entry.file.name,
          state: 'queued' as FileState,
          error: null,
          readError: null,
          extracted: 0,
        })),
      );
      setBusy(true);

      let anyExtracted = false;
      for (const entry of batch) {
        const mark = (patch: Partial<TrackedFile>) =>
          setTracked((rows) =>
            rows.map((row) => (row.id === entry.id ? { ...row, ...patch } : row)),
          );

        mark({ state: 'uploading' });
        const { data, error } = await uploadWorkspaceFile({
          nonprofitId,
          file: entry.file,
          source: 'past_grant',
          uploadedBy: uploadedBy ?? null,
          // A submitted application is fundraising material. This is the one
          // discipline the column's CHECK allows for it, and we know it here.
          discipline: 'development',
        });

        if (error || !data) {
          mark({ state: 'failed', error: error?.message ?? 'Upload failed.' });
          continue;
        }

        // Stored. Now read it, which is the half that fills the library.
        mark({ state: 'reading' });
        const extracted = await readIntoLibrary(data.id);
        if (extracted.count > 0) anyExtracted = true;
        mark({ state: 'done', extracted: extracted.count, readError: extracted.problem });
      }

      setBusy(false);
      // Refetch only when the library actually changed. A batch that stored files
      // but extracted nothing has nothing new for the list to show.
      if (anyExtracted) onUploaded?.();
    },
    [nonprofitId, uploadedBy, onUploaded],
  );

  const onPick = useCallback(
    (list: FileList | null) => {
      if (!list) return;
      void runBatch(Array.from(list));
    },
    [runBatch],
  );

  const doneCount = tracked.filter((row) => row.state === 'done').length;
  const failedCount = tracked.filter((row) => row.state === 'failed').length;
  const answerCount = tracked.reduce((sum, row) => sum + row.extracted, 0);

  return (
    <div style={{ fontFamily: T.font }}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onPick(event.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="Upload past grant applications"
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.9rem',
          padding: '1.05rem 1.15rem',
          borderRadius: '0.9rem',
          cursor: busy ? 'wait' : 'pointer',
          border: `1.5px dashed ${dragging ? GRANTS_ACCENT : T.borderStrong}`,
          background: dragging ? 'rgba(155, 89, 182, 0.08)' : 'transparent',
        }}
      >
        <span
          aria-hidden
          style={{
            width: '2.3rem',
            height: '2.3rem',
            borderRadius: '999px',
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            border: `1.4px dashed ${GRANTS_ACCENT}`,
            color: GRANTS_ACCENT,
          }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
        </span>
        <span style={{ minWidth: 0 }}>
          <span
            style={{
              display: 'block',
              fontSize: '0.95rem',
              fontWeight: 700,
              letterSpacing: '-0.015em',
              color: GRANTS_ACCENT,
              lineHeight: 1.25,
            }}
          >
            Upload past grants
          </span>
          <span
            style={{
              display: 'block',
              fontSize: '0.78rem',
              color: T.muted,
              lineHeight: 1.5,
              marginTop: '0.15rem',
            }}
          >
            Drop applications you have already submitted, or choose files. Several at once is fine,
            up to {MAX_BATCH}.
          </span>
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.txt,.rtf,.md"
        onChange={(event) => {
          onPick(event.target.files);
          event.target.value = '';
        }}
        style={{ display: 'none' }}
        data-testid="past-grant-file-input"
      />

      <PastGrantUploadRows rows={tracked} />

      {!busy && tracked.length > 0 ? (
        <p style={{ margin: '0.55rem 0 0', fontSize: '0.76rem', color: T.muted, lineHeight: 1.55 }}>
          {doneCount > 0 ? (
            <>
              <strong style={{ color: T.ink }}>
                {answerCount > 0
                  ? `${answerCount} answer${answerCount === 1 ? '' : 's'} added to your library.`
                  : `${doneCount} file${doneCount === 1 ? '' : 's'} stored.`}
              </strong>{' '}
              {answerCount > 0
                ? 'They are below, in the org\u2019s own words, ready to reuse on the next application.'
                : 'Filed and searchable as documents. No question and answer pairs could be read out of them, so the library below is unchanged.'}
            </>
          ) : null}
          {failedCount > 0 ? ` ${failedCount} failed and were not stored.` : ''}
        </p>
      ) : null}
    </div>
  );
};

export default PastGrantUpload;
