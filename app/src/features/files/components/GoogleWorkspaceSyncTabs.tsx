import React from 'react';
import { Database, Eye, FileSpreadsheet, FileText, Mail, ShieldCheck } from 'lucide-react';
import type {
  GmailMessageSummary,
  GoogleDocReadResult,
  GoogleDriveFileItem,
  GoogleSheetReadResult,
} from '@api/domains/googleWorkspace';
import { formatLibraryDate } from '../utils/filesFormatters';
import {
  GWS_UI,
  gwsBtnStyle,
  gwsCardRowStyle,
  gwsPreviewBoxStyle,
  gwsPrimaryBtnStyle,
} from './googleWorkspaceSyncStyles';

const mutedNoteStyle: React.CSSProperties = { margin: 0, fontSize: '0.82rem', color: GWS_UI.muted };
const listColStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};
const titleRowStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.4rem' };
/** Sample rows shown in the inline sheet preview box; Save Sheet to Files and Import Rows send every row. */
const SHEET_PREVIEW_SAMPLE_ROWS = 5;

export function GmailUpdatesTab(props: {
  loading: boolean;
  gmailScopeGranted: boolean;
  messages: GmailMessageSummary[];
  busyId: string | null;
  onGrantGmail: () => void;
  onImportMessage: (messageId: string) => void;
}): React.ReactElement {
  if (props.loading)
    return (
      <p role="status" style={mutedNoteStyle}>
        Loading Gmail updates...
      </p>
    );
  if (!props.gmailScopeGranted) {
    return (
      <div data-testid="gws-gmail-scope-prompt" style={gwsCardRowStyle}>
        <div style={{ flex: 1 }}>
          <strong style={{ fontSize: '0.84rem', color: GWS_UI.ink }}>
            Read-only Gmail scope required
          </strong>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: GWS_UI.muted }}>
            Grant read-only Gmail permission so Phil can surface grant notices, donor threads, and
            key updates on screen.
          </p>
        </div>
        <button
          type="button"
          data-testid="gws-grant-gmail-btn"
          onClick={props.onGrantGmail}
          style={gwsPrimaryBtnStyle}
        >
          <ShieldCheck size={14} /> Grant Gmail Read-Only Access
        </button>
      </div>
    );
  }
  if (props.messages.length === 0)
    return <p style={mutedNoteStyle}>No recent Gmail messages found.</p>;
  return (
    <div style={listColStyle}>
      {props.messages.map((msg) => (
        <div key={msg.id} data-testid={`gws-gmail-row-${msg.id}`} style={gwsCardRowStyle}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={titleRowStyle}>
              <Mail size={13} color={GWS_UI.gold} />
              <strong style={{ fontSize: '0.83rem', color: GWS_UI.ink }}>
                {msg.subject || '(No subject)'}
              </strong>
            </div>
            <div style={{ fontSize: '0.73rem', color: GWS_UI.muted, marginTop: '0.15rem' }}>
              {msg.from} {msg.date ? `· ${msg.date}` : ''}
            </div>
            {msg.snippet ? (
              <p style={{ margin: '0.3rem 0 0', fontSize: '0.77rem', color: GWS_UI.ink }}>
                {msg.snippet}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            disabled={props.busyId === msg.id}
            onClick={() => props.onImportMessage(msg.id)}
            style={gwsPrimaryBtnStyle}
          >
            {props.busyId === msg.id ? 'Syncing...' : 'Sync to Workspace'}
          </button>
        </div>
      ))}
    </div>
  );
}

export function GoogleDocsTab(props: {
  loading: boolean;
  docs: GoogleDriveFileItem[];
  docPreview: GoogleDocReadResult | null;
  busyId: string | null;
  onPreviewDoc: (docId: string) => void;
  onImportDoc: (docId: string) => void;
}): React.ReactElement {
  if (props.loading)
    return (
      <p role="status" style={mutedNoteStyle}>
        Loading Google Docs...
      </p>
    );
  return (
    <div style={listColStyle}>
      {props.docPreview ? (
        <div data-testid="gws-doc-preview" style={gwsPreviewBoxStyle}>
          <strong style={{ display: 'block', marginBottom: '0.35rem', color: GWS_UI.ink }}>
            {props.docPreview.title}
          </strong>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: GWS_UI.ink }}>
            {props.docPreview.contentText || 'This Google Doc contains no text.'}
          </p>
        </div>
      ) : null}
      {props.docs.length === 0 ? (
        <p style={mutedNoteStyle}>No Google Docs found in your Google Drive.</p>
      ) : (
        props.docs.map((doc) => (
          <div key={doc.id} data-testid={`gws-doc-row-${doc.id}`} style={gwsCardRowStyle}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={titleRowStyle}>
                <FileText size={13} color={GWS_UI.gold} />
                <strong style={{ fontSize: '0.83rem', color: GWS_UI.ink }}>{doc.name}</strong>
              </div>
              {doc.modifiedTime ? (
                <div style={{ fontSize: '0.72rem', color: GWS_UI.muted, marginTop: '0.15rem' }}>
                  Updated {formatLibraryDate(doc.modifiedTime) || doc.modifiedTime}
                </div>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button type="button" onClick={() => props.onPreviewDoc(doc.id)} style={gwsBtnStyle}>
                <Eye size={13} /> Preview
              </button>
              <button
                type="button"
                disabled={props.busyId === doc.id}
                onClick={() => props.onImportDoc(doc.id)}
                style={gwsPrimaryBtnStyle}
              >
                {props.busyId === doc.id ? 'Syncing...' : 'Sync Doc'}
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function GoogleSheetsTab(props: {
  loading: boolean;
  sheets: GoogleDriveFileItem[];
  sheetPreview: { spreadsheetId: string; data: GoogleSheetReadResult } | null;
  busyId: string | null;
  onPreviewSheet: (sheetId: string) => void;
  onSaveSheetToFiles: (sheetId: string) => void;
  onImportCanonicalRows: (sheetId: string, loaded?: GoogleSheetReadResult) => void;
}): React.ReactElement {
  if (props.loading)
    return (
      <p role="status" style={mutedNoteStyle}>
        Loading Google Sheets...
      </p>
    );
  const pv = props.sheetPreview?.data;
  const thStyle: React.CSSProperties = {
    textAlign: 'left',
    padding: '0.25rem 0.4rem',
    borderBottom: `1px solid ${GWS_UI.borderStrong}`,
  };
  const tdStyle: React.CSSProperties = {
    padding: '0.22rem 0.4rem',
    borderBottom: `1px solid ${GWS_UI.border}`,
  };
  return (
    <div style={listColStyle}>
      {pv ? (
        <div data-testid="gws-sheet-preview" style={gwsPreviewBoxStyle}>
          <strong style={{ display: 'block', marginBottom: '0.35rem', color: GWS_UI.ink }}>
            {pv.title || 'Sheet Preview'} {pv.sheetName ? `(${pv.sheetName})` : ''} ·{' '}
            {pv.rows.length} rows
          </strong>
          {pv.headers.length > 0 ? (
            <>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
                <thead>
                  <tr>
                    {pv.headers.map((h) => (
                      <th key={h} style={thStyle}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pv.rows.slice(0, SHEET_PREVIEW_SAMPLE_ROWS).map((row, idx) => (
                    <tr key={idx}>
                      {pv.headers.map((h) => (
                        <td key={h} style={tdStyle}>
                          {row[h] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {pv.rows.length > SHEET_PREVIEW_SAMPLE_ROWS ? (
                <p
                  data-testid="gws-sheet-preview-overflow"
                  style={{ ...mutedNoteStyle, marginTop: '0.35rem' }}
                >
                  Showing {SHEET_PREVIEW_SAMPLE_ROWS} of {pv.rows.length} rows (
                  {pv.rows.length - SHEET_PREVIEW_SAMPLE_ROWS} more rows included when saving or
                  importing).
                </p>
              ) : null}
            </>
          ) : (
            <p style={mutedNoteStyle}>No columns found in this sheet.</p>
          )}
        </div>
      ) : null}
      {props.sheets.length === 0 ? (
        <p style={mutedNoteStyle}>No Google Sheets found in your Google Drive.</p>
      ) : (
        props.sheets.map((sh) => {
          const cached = props.sheetPreview?.spreadsheetId === sh.id ? pv : undefined;
          return (
            <div key={sh.id} data-testid={`gws-sheet-row-${sh.id}`} style={gwsCardRowStyle}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={titleRowStyle}>
                  <FileSpreadsheet size={13} color={GWS_UI.gold} />
                  <strong style={{ fontSize: '0.83rem', color: GWS_UI.ink }}>{sh.name}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => props.onPreviewSheet(sh.id)}
                  style={gwsBtnStyle}
                >
                  <Eye size={13} /> Preview
                </button>
                <button
                  type="button"
                  disabled={props.busyId === `save:${sh.id}`}
                  onClick={() => props.onSaveSheetToFiles(sh.id)}
                  style={gwsBtnStyle}
                >
                  Save Sheet to Files
                </button>
                <button
                  type="button"
                  disabled={props.busyId === `canonical:${sh.id}`}
                  onClick={() => props.onImportCanonicalRows(sh.id, cached)}
                  style={gwsPrimaryBtnStyle}
                >
                  <Database size={13} /> Import Rows to Canonical Record
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
