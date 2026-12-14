import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  parseSanitizedSheetContent,
  parseSyncedEmailContent,
} from '../utils/syncedGooglePreviewParser';
import { GWS_UI, gwsSyncedCardStyle } from './googleWorkspaceSyncStyles';

const cellPad: React.CSSProperties = {
  textAlign: 'left',
  padding: '0.45rem 0.65rem',
  borderBottom: `1px solid ${GWS_UI.border}`,
};

export function SyncedKnowledgeBody(props: {
  text: string;
  fallbackTitle: string;
  isEmail: boolean;
  isSheet: boolean;
}): React.ReactElement {
  if (!props.text) {
    return (
      <p style={{ color: GWS_UI.muted, fontSize: '0.86rem' }}>
        No extracted text is stored for this item yet.
      </p>
    );
  }
  if (props.isEmail) {
    const email = parseSyncedEmailContent(props.text, props.fallbackTitle);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div
          data-testid="synced-gmail-header"
          style={{ ...gwsSyncedCardStyle, fontSize: '0.8rem' }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: '0.35rem' }}>
            Subject: {email.subject}
          </div>
          {email.from ? (
            <div>
              <strong>From:</strong> {email.from}
            </div>
          ) : null}
          {email.date ? (
            <div>
              <strong>Date:</strong> {email.date}
            </div>
          ) : null}
          {email.attachments ? (
            <div>
              <strong>Attachments:</strong> {email.attachments}
            </div>
          ) : null}
        </div>
        <article
          data-testid="synced-gmail-body"
          style={{
            ...gwsSyncedCardStyle,
            whiteSpace: 'pre-wrap',
            lineHeight: 1.6,
            fontSize: '0.86rem',
          }}
        >
          {email.body}
        </article>
      </div>
    );
  }
  if (props.isSheet) {
    const sheet = parseSanitizedSheetContent(props.text);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {sheet.governanceNote ? (
          <div
            data-testid="synced-sheet-governance-note"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.8rem',
              borderRadius: 8,
              background: GWS_UI.goldSoft,
              border: `1px solid ${GWS_UI.gold}`,
              fontSize: '0.78rem',
            }}
          >
            <ShieldCheck size={14} color={GWS_UI.gold} /> {sheet.governanceNote}
          </div>
        ) : null}
        {sheet.columns.length > 0 && sheet.rows.length > 0 ? (
          <div
            style={{
              overflowX: 'auto',
              borderRadius: 10,
              border: `1px solid ${GWS_UI.border}`,
              background: GWS_UI.card,
            }}
          >
            <table
              data-testid="synced-sheet-table"
              style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}
            >
              <thead>
                <tr>
                  {sheet.columns.map((c) => (
                    <th key={c} scope="col" style={cellPad}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r, i) => (
                  <tr key={i}>
                    {sheet.columns.map((c) => (
                      <td key={c} style={cellPad}>
                        {r[c] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre
            style={{
              ...gwsSyncedCardStyle,
              margin: 0,
              whiteSpace: 'pre-wrap',
              fontSize: '0.82rem',
            }}
          >
            {props.text}
          </pre>
        )}
      </div>
    );
  }
  return (
    <article
      data-testid="synced-doc-content"
      style={{ ...gwsSyncedCardStyle, lineHeight: 1.65, fontSize: '0.88rem' }}
    >
      {props.text.split(/\n{2,}/).map((para, idx) => (
        <p key={idx} style={{ margin: idx === 0 ? 0 : '0.85rem 0 0', whiteSpace: 'pre-wrap' }}>
          {para}
        </p>
      ))}
    </article>
  );
}
