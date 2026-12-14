import React from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import Modal from '@components/ui/Modal';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { GmailUpdatesTab, GoogleDocsTab, GoogleSheetsTab } from './GoogleWorkspaceSyncTabs';
import {
  GWS_UI,
  gwsAlertStyle,
  gwsAuthBoxStyle,
  gwsBtnStyle,
  gwsConnectedBarStyle,
  gwsPrimaryBtnStyle,
  gwsStatusBannerStyle,
} from './googleWorkspaceSyncStyles';
import { useGoogleWorkspaceSync, type GoogleWorkspaceSyncTab } from './useGoogleWorkspaceSync';

export type { GoogleWorkspaceSyncTab };

export interface GoogleWorkspaceSyncModalProps {
  isOpen: boolean;
  nonprofitId?: string | null;
  initialTab?: GoogleWorkspaceSyncTab;
  autoSyncOnOpen?: boolean;
  onClose: () => void;
  onRefresh?: () => void;
  onSynced?: (summary: Record<string, unknown>) => void;
}

const TABS: ReadonlyArray<{ id: GoogleWorkspaceSyncTab; label: string }> = [
  { id: 'gmail', label: 'Gmail Updates' },
  { id: 'docs', label: 'Google Docs' },
  { id: 'sheets', label: 'Google Sheets' },
];

const updateRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.5rem',
  padding: '0.45rem 0.7rem',
  borderRadius: 8,
  border: `1px solid ${GWS_UI.border}`,
  fontSize: '0.77rem',
};

export function GoogleWorkspaceSyncModal(props: GoogleWorkspaceSyncModalProps): React.ReactElement {
  const st = useGoogleWorkspaceSync(props);

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      size="lg"
      layer="workspaceDialog"
      aria-label="Google Workspace Sync"
    >
      <Modal.Header
        title="Google Workspace Sync"
        subtitle="Read-only updates across Gmail, Google Docs, and Google Sheets."
        icon={ShieldCheck}
        onClose={props.onClose}
      />
      <Modal.Body>
        <div
          data-testid="google-workspace-sync-modal"
          style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', color: GWS_UI.ink }}
        >
          {st.error ? (
            <div role="alert" style={gwsAlertStyle}>
              <AlertCircle size={15} /> <span>{st.error}</span>
            </div>
          ) : null}

          {st.checkingConn ? (
            <p role="status" style={{ margin: 0, fontSize: '0.84rem', color: GWS_UI.muted }}>
              Checking Google Workspace connection...
            </p>
          ) : !st.connected ? (
            <div data-testid="gws-authorize-screen" style={gwsAuthBoxStyle}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', color: GWS_UI.ink }}>
                Authorize Google Workspace (Gmail, Docs &amp; Sheets)
              </h3>
              <p style={{ margin: 0, fontSize: '0.82rem', color: GWS_UI.muted, lineHeight: 1.5 }}>
                Once connected, Phil reads your organization&apos;s Google Docs, Google Sheets, and
                Gmail updates in read-only mode and surfaces new updates directly on screen.
              </p>
              <div>
                <button
                  type="button"
                  data-testid="gws-connect-account-btn"
                  disabled={st.busyId === 'oauth'}
                  onClick={() => void st.handleAuthorizeGoogle()}
                  style={gwsPrimaryBtnStyle}
                >
                  <ShieldCheck size={14} />
                  {st.busyId === 'oauth' ? 'Opening Google...' : 'Connect Google Account'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div style={gwsConnectedBarStyle}>
                <span
                  data-testid="gws-connected-email"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2 size={14} color="var(--ml-color-success, #15803d)" />
                  {st.googleEmail || 'Google Workspace connected'}
                </span>
                <button
                  type="button"
                  data-testid="gws-sync-now-btn"
                  disabled={st.syncingAll}
                  onClick={() => void st.handleSyncNow()}
                  style={gwsPrimaryBtnStyle}
                >
                  <RefreshCw size={13} />
                  {st.syncingAll ? 'Checking for updates...' : 'Check for Updates Now'}
                </button>
              </div>

              {st.statusNote ? (
                <div role="status" data-testid="gws-sync-status" style={gwsStatusBannerStyle}>
                  {st.statusNote}
                </div>
              ) : null}

              {st.syncSummary && st.syncSummary.updates.length > 0 ? (
                <div
                  data-testid="gws-updates-feed"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    maxHeight: '10rem',
                    overflowY: 'auto',
                  }}
                >
                  {st.syncSummary.updates.map((u) => {
                    const href = safeExternalHref(u.webViewLink);
                    return (
                      <div key={`${u.sourceKind}-${u.workspaceFileId}`} style={updateRowStyle}>
                        <div style={{ minWidth: 0 }}>
                          <strong>{u.title}</strong>
                          {u.summary ? (
                            <span style={{ color: GWS_UI.muted }}>{` · ${u.summary}`}</span>
                          ) : null}
                        </div>
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={gwsBtnStyle}
                          >
                            Open <ExternalLink size={12} />
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <div
                role="tablist"
                aria-label="Google Workspace sources"
                style={{ display: 'flex', gap: '0.4rem' }}
              >
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={st.activeTab === tab.id}
                    onClick={() => st.setActiveTab(tab.id)}
                    style={st.activeTab === tab.id ? gwsPrimaryBtnStyle : gwsBtnStyle}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {st.activeTab === 'gmail' ? (
                <GmailUpdatesTab
                  loading={st.tabLoading}
                  gmailScopeGranted={st.gmailScopeGranted}
                  messages={st.gmailMessages}
                  busyId={st.busyId}
                  onGrantGmail={() => void st.handleAuthorizeGoogle()}
                  onImportMessage={(msgId) => void st.importGmail(msgId)}
                />
              ) : st.activeTab === 'docs' ? (
                <GoogleDocsTab
                  loading={st.tabLoading}
                  docs={st.docs}
                  docPreview={st.docPreview}
                  busyId={st.busyId}
                  onPreviewDoc={(docId) => void st.previewDoc(docId)}
                  onImportDoc={(docId) => void st.importDoc(docId)}
                />
              ) : (
                <GoogleSheetsTab
                  loading={st.tabLoading}
                  sheets={st.sheets}
                  sheetPreview={st.sheetPreview}
                  busyId={st.busyId}
                  onPreviewSheet={(sheetId) => void st.previewSheet(sheetId)}
                  onSaveSheetToFiles={(sheetId) => void st.saveSheetToFiles(sheetId)}
                  onImportCanonicalRows={(sheetId, loaded) =>
                    void st.importCanonicalRows(sheetId, loaded)
                  }
                />
              )}
            </>
          )}
        </div>
      </Modal.Body>
    </Modal>
  );
}
