import React, { useMemo } from 'react';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import { readDocumentChecklist, type RequiredDocView } from './exportPipeline';

/**
 * Reflects the application's `document_checklist` column: each required document
 * and its state. Read-only and defensive (a missing or malformed checklist
 * yields an honest empty state). This does not invent documents or claim a doc
 * is attached when the column does not say so.
 */

export interface RequiredDocsChecklistProps {
  /** Raw `nonprofit_grant_applications.document_checklist` JSON. */
  documentChecklist: unknown;
}

function statusColor(status: string): { bg: string; fg: string } {
  const s = status.toLowerCase();
  if (s === 'complete' || s === 'done' || s === 'attached' || s === 'ready') {
    return { bg: T.goldSoft, fg: T.gold };
  }
  return { bg: T.bgSurface, fg: T.muted };
}

function DocRow({ doc }: { doc: RequiredDocView }): React.ReactElement {
  const c = statusColor(doc.status);
  return (
    <li
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.5rem',
        padding: '0.4rem 0',
        borderBottom: `1px solid ${T.borderSubtle}`,
      }}
    >
      <span style={{ color: T.ink, fontSize: '0.82rem' }}>
        {doc.name}
        {doc.required ? (
          <span style={{ color: T.muted, fontSize: '0.7rem', marginLeft: '0.4rem' }}>required</span>
        ) : (
          <span style={{ color: T.muted, fontSize: '0.7rem', marginLeft: '0.4rem' }}>optional</span>
        )}
      </span>
      <span
        style={{
          background: c.bg,
          color: c.fg,
          borderRadius: '999px',
          padding: '0.1rem 0.5rem',
          fontSize: '0.7rem',
          fontWeight: 600,
        }}
      >
        {doc.status}
      </span>
    </li>
  );
}

const RequiredDocsChecklist: React.FC<RequiredDocsChecklistProps> = ({ documentChecklist }) => {
  const docs = useMemo(() => readDocumentChecklist(documentChecklist), [documentChecklist]);

  return (
    <section
      aria-label="Required documents"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
    >
      <h4 style={{ color: T.ink, fontSize: '0.88rem', fontWeight: 600, margin: 0 }}>
        Required documents
      </h4>
      {docs.length === 0 ? (
        <p role="status" style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          No required documents listed for this application yet.
        </p>
      ) : (
        <ul aria-label="Document checklist" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {docs.map((doc, i) => (
            <DocRow key={`${doc.name}-${i}`} doc={doc} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default RequiredDocsChecklist;
