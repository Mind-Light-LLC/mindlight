import type { FileEvidence } from '@api/fileEvidence';
import type { Discipline } from '@lib/disciplines';
import { dispatchStageDocumentUpdates } from '../utils/stageDocumentUpdates';
import { FT as T } from './finderTokens';

interface FileEvidencePanelProps {
  evidence: FileEvidence | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  fileId?: string | null;
  fileTitle?: string | null;
  discipline?: Discipline | null;
}

const actionButtonStyle = {
  font: 'inherit',
  padding: '0.35rem 0.6rem',
  borderRadius: 8,
  color: T.ink,
  background: 'transparent',
  border: `1px solid ${T.borderStrong}`,
  cursor: 'pointer',
} as const;

export function FileEvidencePanel({
  evidence,
  loading,
  error,
  onRefresh,
  fileId = null,
  fileTitle = null,
  discipline = null,
}: FileEvidencePanelProps) {
  const refresh = (
    <button type="button" onClick={onRefresh} style={actionButtonStyle}>
      Refresh evidence
    </button>
  );
  if (loading) return <p role="status">Loading source evidence.</p>;
  if (error)
    return (
      <div role="alert">
        {error}{' '}
        <button type="button" onClick={onRefresh}>
          Try again
        </button>
      </div>
    );
  if (!evidence)
    return (
      <div>
        <p>No extraction is available for this file.</p>
        {refresh}
      </div>
    );
  if (evidence.status !== 'succeeded')
    return (
      <div>
        <p>
          {evidence.status === 'failed' || evidence.status === 'unsupported'
            ? 'This file could not be read. Open the original to review it.'
            : 'Extraction is not complete yet.'}
        </p>
        {refresh}
      </div>
    );

  const canStage = Boolean(fileId && evidence.extractionTier !== 'none');

  return (
    <section
      aria-label="Source evidence"
      style={{
        fontSize: '0.78rem',
        lineHeight: 1.5,
        color: T.ink,
        marginTop: '1rem',
        overflowWrap: 'anywhere',
      }}
    >
      <strong>Source evidence</strong>
      <div style={{ marginTop: '0.4rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        {refresh}
        {canStage && fileId ? (
          <button
            type="button"
            onClick={() =>
              dispatchStageDocumentUpdates({
                workspaceFileId: fileId,
                title: fileTitle,
                documentType: null,
                discipline,
              })
            }
            style={{
              ...actionButtonStyle,
              borderColor: T.gold,
              background: T.goldSoft,
              color: T.gold,
              fontWeight: 600,
            }}
          >
            Stage workspace updates
          </button>
        ) : null}
      </div>
      {evidence.needsRefresh ? (
        <p role="status">
          The file record changed since this extraction. Review the original before using these
          statements.
        </p>
      ) : null}
      {evidence.truncated ? <p>Only part of this file was read.</p> : null}
      {evidence.derivationTruncated ? (
        <p>Proposed statements cover only part of the extracted text.</p>
      ) : null}
      {evidence.facts.length === 0 ? (
        <p>No proposed statements are available. Open the original to review its contents.</p>
      ) : (
        <p style={{ color: T.muted }}>
          Check each statement against its source before using it in a report.
        </p>
      )}
      {evidence.facts.map((fact, index) => (
        <details
          key={`${index}-${fact.quote}`}
          style={{ borderTop: `1px solid ${T.borderSubtle}`, padding: '0.6rem 0' }}
        >
          <summary style={{ cursor: 'pointer' }}>Proposed statement: {fact.fact}</summary>
          <blockquote
            style={{
              margin: '0.6rem 0',
              paddingLeft: '0.6rem',
              borderLeft: `2px solid ${T.borderStrong}`,
            }}
          >
            {fact.quote}
          </blockquote>
          <p style={{ color: T.muted, margin: 0 }}>
            {fact.locations.length ? fact.locations.join('; ') : 'Exact location unavailable.'}
          </p>
          {fact.evidenceStatus === 'ambiguous' ? (
            <p>This quote appears in more than one location.</p>
          ) : null}
        </details>
      ))}
      {evidence.sourceRevision ? (
        <details style={{ marginTop: '0.6rem', color: T.muted }}>
          <summary>Source revision</summary>
          <code>{evidence.sourceRevision}</code>
        </details>
      ) : null}
    </section>
  );
}
