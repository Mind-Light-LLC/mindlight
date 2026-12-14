import React from 'react';
import { Check, AlertCircle, Loader2 } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, URGENT } from '../grantWorkspaceTokens';

/** Where one file is in the store-then-read sequence. */
export type FileState = 'queued' | 'uploading' | 'reading' | 'done' | 'failed';

export interface TrackedFile {
  id: string;
  name: string;
  state: FileState;
  /** The upload failed. The file is not stored. */
  error: string | null;
  /** The file stored fine but could not be read. Different severity, see below. */
  readError: string | null;
  /** Answers this file put into the library. */
  extracted: number;
}

const DONE_GREEN = 'var(--ml-color-success)';

function tone(row: TrackedFile): string {
  if (row.state === 'failed') return URGENT;
  return T.muted;
}

/**
 * Per-file result rows for a past-grant upload batch.
 *
 * A batch where two of five files failed has to say WHICH two, so each file gets
 * its own line rather than a single rolled-up count.
 *
 * The two failures are deliberately not equal. A failed upload is red: the file is
 * not stored and the user has to retry it. A file that stored but could not be read
 * is not red: their document is safe, only the answer extraction came up empty, and
 * colouring that as an error would send them re-uploading a file that is already
 * there.
 */
const PastGrantUploadRows: React.FC<{ rows: readonly TrackedFile[] }> = ({ rows }) => {
  if (rows.length === 0) return null;

  return (
    <ul
      aria-label="Upload results"
      style={{
        listStyle: 'none',
        margin: '0.7rem 0 0',
        padding: 0,
        display: 'grid',
        gap: '0.3rem',
      }}
    >
      {rows.map((row) => (
        <li
          key={row.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.76rem',
            color: tone(row),
          }}
        >
          {row.state === 'done' ? (
            <Check size={13} color={DONE_GREEN} aria-hidden />
          ) : row.state === 'failed' ? (
            <AlertCircle size={13} color={URGENT} aria-hidden />
          ) : (
            <Loader2 size={13} aria-hidden />
          )}
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '20rem',
            }}
          >
            {row.name}
          </span>
          {row.state === 'reading' ? <span>reading it now</span> : null}
          {row.state === 'done' && row.extracted > 0 ? (
            <span style={{ color: DONE_GREEN }}>
              {row.extracted} answer{row.extracted === 1 ? '' : 's'}
            </span>
          ) : null}
          {row.error ? <span>{row.error}</span> : null}
          {row.readError ? <span>stored, but {row.readError}</span> : null}
        </li>
      ))}
    </ul>
  );
};

export default PastGrantUploadRows;
