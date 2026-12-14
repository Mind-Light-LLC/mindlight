import React, { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, FileSpreadsheet, FileText, Mail } from 'lucide-react';
import type { LibraryItem } from '@api';
import googleWorkspace, {
  type SyncedWorkspaceFileContentResult,
} from '@api/domains/googleWorkspace';
import {
  extractWorkspaceFileId,
  isSyncedGoogleWorkspaceItem,
} from '../utils/syncedGooglePreviewParser';
import { GWS_UI, gwsPrimaryBtnStyle } from './googleWorkspaceSyncStyles';
import { SyncedKnowledgeBody } from './SyncedKnowledgeBody';

export { extractWorkspaceFileId, isSyncedGoogleWorkspaceItem };

export interface SyncedKnowledgePreviewProps {
  item: LibraryItem;
  fileUrl: string;
  nonprofitId?: string;
}

export function SyncedKnowledgePreview({
  item,
  fileUrl,
  nonprofitId,
}: SyncedKnowledgePreviewProps): React.ReactElement {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [data, setData] = useState<SyncedWorkspaceFileContentResult | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const rawId = extractWorkspaceFileId(item.id);

  useEffect(() => {
    if (!nonprofitId || !rawId) {
      setStatus('error');
      setErrMsg('Workspace context is required to load synced content.');
      return undefined;
    }
    let cancelled = false;
    setStatus('loading');
    setErrMsg(null);
    void googleWorkspace
      .readSyncedWorkspaceFileContent(nonprofitId, rawId)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setErrMsg(err instanceof Error ? err.message : 'Could not load synced content.');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, rawId]);

  if (status === 'loading') {
    return (
      <div role="status" style={{ margin: 'auto', padding: '2rem', color: GWS_UI.muted }}>
        Loading synced Google content...
      </div>
    );
  }
  if (status === 'error' || !data) {
    return (
      <div
        role="alert"
        style={{ margin: 'auto', textAlign: 'center', padding: '2rem', maxWidth: 420 }}
      >
        <p
          style={{
            color: 'var(--ml-color-danger, #b42318)',
            fontSize: '0.86rem',
            margin: '0 0 1rem',
          }}
        >
          <AlertCircle size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          {errMsg || 'Could not load synced content.'}
        </p>
        <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={gwsPrimaryBtnStyle}>
          Open in Google <ExternalLink size={13} />
        </a>
      </div>
    );
  }

  const text = (data.contentText ?? '').trim();
  const mime = (data.mimeType ?? item.mimeType ?? '').trim().toLowerCase();
  const isEmail = mime === 'message/rfc822' || fileUrl.includes('mail.google.com');
  const isSheet =
    mime === 'application/vnd.google-apps.spreadsheet' || fileUrl.includes('/spreadsheets/');

  return (
    <div
      data-testid="synced-knowledge-preview"
      style={{
        width: '100%',
        padding: '1.25rem 1.5rem',
        boxSizing: 'border-box',
        overflow: 'auto',
        color: GWS_UI.ink,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.9rem',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.76rem',
            color: GWS_UI.muted,
            fontWeight: 600,
          }}
        >
          {isEmail ? (
            <Mail size={14} color={GWS_UI.gold} />
          ) : isSheet ? (
            <FileSpreadsheet size={14} color={GWS_UI.gold} />
          ) : (
            <FileText size={14} color={GWS_UI.gold} />
          )}
          {isEmail ? 'Synced Gmail Update' : isSheet ? 'Synced Google Sheet' : 'Synced Google Doc'}
        </span>
        <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={gwsPrimaryBtnStyle}>
          Open in Google <ExternalLink size={13} />
        </a>
      </div>
      <SyncedKnowledgeBody
        text={text}
        fallbackTitle={data.title || item.title}
        isEmail={isEmail}
        isSheet={isSheet}
      />
    </div>
  );
}
