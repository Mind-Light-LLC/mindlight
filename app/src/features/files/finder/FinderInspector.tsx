/**
 * The inspector: the selected file, beside the list rather than covering it.
 *
 * Shows what is actually known and nothing more. When a document was never
 * read, it says so rather than leaving a blank where a summary would go, which
 * is the same rule the knowledge indexer applies when it writes "currently
 * unfiled".
 */

import type { LibraryItem } from '@api';
import { formatFileSize } from '@lib/uploadGuard';
import { Download, ExternalLink } from 'lucide-react';
import { accentFor, disciplineLabelFor, kindLabelFor } from './finderModel';
import { formatLibraryDate } from '../utils/filesFormatters';
import { FT as T } from './finderTokens';
import { useFileEvidence } from '../hooks/useFileEvidence';
import { FileEvidencePanel } from './FileEvidencePanel';

export interface FinderInspectorProps {
  nonprofitId?: string;
  item: LibraryItem | null;
  onPreview: (item: LibraryItem) => void;
  onDownload: (item: LibraryItem) => void;
}

const metaRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '0.6rem',
  fontSize: '0.76rem',
  padding: '0.22rem 0',
};

export function FinderInspector({
  item,
  onPreview,
  onDownload,
  nonprofitId = '',
}: FinderInspectorProps) {
  const fileId = item?.kind === 'workspace_file' ? item.id.replace(/^workspace_file-/, '') : null;
  const source = useFileEvidence(nonprofitId, fileId);
  if (!item) {
    return (
      <aside
        data-testid="finder-inspector"
        style={{
          borderLeft: `1px solid ${T.borderSubtle}`,
          padding: '1rem',
          background: T.bgSurface,
          minWidth: 0,
        }}
      >
        <p style={{ fontSize: '0.8rem', color: T.muted, margin: 0 }}>
          Select a file to see it here.
        </p>
      </aside>
    );
  }

  const isImage = (item.mimeType ?? '').startsWith('image/');
  const accent = accentFor(item);
  const filedUnder = item.discipline
    ? `${disciplineLabelFor(item)}${item.folderLabel ? ` / ${item.folderLabel}` : ''}`
    : 'Not filed yet';

  return (
    <aside
      data-testid="finder-inspector"
      style={{
        borderLeft: `1px solid ${T.borderSubtle}`,
        padding: '1rem',
        background: T.bgSurface,
        overflowY: 'auto',
        minWidth: 0,
      }}
    >
      <div
        style={{
          aspectRatio: '8.5 / 11',
          border: `1px solid ${T.borderSubtle}`,
          borderRadius: 10,
          background: T.card,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          marginBottom: '0.75rem',
        }}
      >
        {isImage && item.url ? (
          <img
            src={item.url}
            alt=""
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
        ) : (
          <span style={{ fontSize: '0.72rem', color: T.muted }}>{kindLabelFor(item)}</span>
        )}
      </div>

      <p
        style={{
          fontWeight: 600,
          fontSize: '0.88rem',
          margin: '0 0 0.35rem',
          wordBreak: 'break-word',
          color: T.ink,
        }}
      >
        {item.title}
      </p>
      <span
        style={{
          display: 'inline-block',
          fontSize: '0.64rem',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          padding: '0.14rem 0.42rem',
          borderRadius: 4,
          border: `1px solid ${accent}`,
          color: accent,
        }}
      >
        {kindLabelFor(item)}
      </span>

      <dl style={{ margin: '0.7rem 0 0', color: T.muted }}>
        <div style={metaRow}>
          <dt>Filed under</dt>
          <dd style={{ margin: 0, color: T.ink, textAlign: 'right' }}>{filedUnder}</dd>
        </div>
        {item.fileSizeBytes ? (
          <div style={metaRow}>
            <dt>Size</dt>
            <dd style={{ margin: 0, color: T.ink }}>{formatFileSize(item.fileSizeBytes)}</dd>
          </div>
        ) : null}
        <div style={metaRow}>
          <dt>Saved</dt>
          <dd style={{ margin: 0, color: T.ink }}>
            {formatLibraryDate(item.createdAt) || 'Unknown'}
          </dd>
        </div>
      </dl>

      {!item.discipline ? (
        <p
          style={{
            marginTop: '0.7rem',
            borderLeft: `2px solid ${T.borderStrong}`,
            paddingLeft: '0.6rem',
            fontSize: '0.75rem',
            color: T.muted,
          }}
        >
          Nothing in this file matched a discipline, so it was not filed on a guess. Move it once
          you know where it belongs.
        </p>
      ) : null}

      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.9rem' }}>
        <button
          type="button"
          onClick={() => onPreview(item)}
          style={{
            flex: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.3rem',
            fontSize: '0.78rem',
            padding: '0.4rem 0.6rem',
            borderRadius: 8,
            border: `1px solid ${T.borderStrong}`,
            background: 'transparent',
            color: T.ink,
            cursor: 'pointer',
          }}
        >
          <ExternalLink size={13} /> Open
        </button>
        <button
          type="button"
          onClick={() => onDownload(item)}
          aria-label="Download"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0.4rem 0.55rem',
            borderRadius: 8,
            border: `1px solid ${T.borderStrong}`,
            background: 'transparent',
            color: T.ink,
            cursor: 'pointer',
          }}
        >
          <Download size={13} />
        </button>
      </div>
      {fileId && nonprofitId ? (
        <FileEvidencePanel
          evidence={source.evidence}
          loading={source.loading}
          error={source.error}
          onRefresh={source.refresh}
          fileId={fileId}
          fileTitle={item.title}
          discipline={item.discipline}
        />
      ) : null}
    </aside>
  );
}
