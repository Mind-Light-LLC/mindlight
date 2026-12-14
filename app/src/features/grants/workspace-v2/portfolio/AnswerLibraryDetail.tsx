import React from 'react';
import { FileText } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, grantsGlass } from '../grantWorkspaceTokens';
import type { AnswerLibraryEntry, AnswerProvenance } from './answerLibraryModel';
import styles from './answerLibrary.module.css';

interface Props {
  entry: AnswerLibraryEntry;
  provenance: AnswerProvenance | null;
  busy: boolean;
  onAbandon: (id: string) => void;
  onRestore: (id: string) => void;
}

const AnswerLibraryDetail: React.FC<Props> = ({
  entry,
  provenance,
  busy,
  onAbandon,
  onRestore,
}) => {
  const retired = Boolean(entry.supersededAt);
  const reuseCaption =
    typeof entry.reuseCount === 'number' && entry.reuseCount > 0
      ? `Reused in ${entry.reuseCount} ${entry.reuseCount === 1 ? 'application' : 'applications'}`
      : retired
        ? 'Retired answer'
        : 'Your answer';
  return (
    <article
      className={styles.readingPanel}
      style={grantsGlass('surface')}
      aria-label={`Selected answer: ${entry.label}`}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '0.5rem',
        }}
      >
        <span className={styles.eyebrow}>The answer and its sources</span>
        <span className={styles.muted} style={{ fontSize: '0.75rem' }}>
          {reuseCaption}
        </span>
      </div>
      <h3 className={styles.detailTitle}>{entry.label}</h3>
      <p className={styles.answerText}>{entry.text}</p>
      <div className={styles.provenanceSection}>
        {provenance?.isImported && (
          <p className={styles.muted}>
            Imported from a past application. Review it before reusing.
            {provenance.fileInfo ? ` Source: ${provenance.fileInfo.fileName}.` : ''}
          </p>
        )}
        {provenance?.funderQuestion && (
          <div className={styles.context}>
            <span className={styles.eyebrow}>Original question</span>
            <p>{provenance.funderQuestion}</p>
          </div>
        )}
        {provenance?.section && <p className={styles.muted}>Section: {provenance.section}</p>}
        <span className={styles.eyebrow}>Source evidence</span>
        {provenance?.citedEvidence.length ? (
          provenance.citedEvidence.map((evidence, index) => (
            <div key={index} className={styles.evidenceItem}>
              <strong>
                <FileText size={15} aria-hidden />
                {evidence.label}
              </strong>
              {evidence.snippet && <p>{evidence.snippet}</p>}
            </div>
          ))
        ) : (
          <p className={styles.muted}>No source evidence recorded for this answer.</p>
        )}
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.75rem 0.9rem',
            borderRadius: '0.65rem',
            border: `1px solid ${T.borderSubtle}`,
            background: T.bgSurface,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.18rem',
          }}
        >
          <strong style={{ fontSize: '0.82rem', color: T.ink }}>
            Phil will refresh the numbers from Programs when the year closes
          </strong>
          <span className={styles.muted} style={{ fontSize: '0.76rem' }}>
            The words stay yours; only the cited figures move.
          </span>
        </div>
      </div>
      <div className={styles.rowActions}>
        <span className={styles.muted}>
          {retired ? 'Retired. Phil will not reuse this.' : 'Available for Phil to reuse.'}
        </span>
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={() => (retired ? onRestore(entry.id) : onAbandon(entry.id))}
        >
          {retired ? 'Restore for reuse' : 'Retire answer'}
        </button>
      </div>
    </article>
  );
};
export default AnswerLibraryDetail;
