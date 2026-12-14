import { useCallback, useEffect, useRef, useState } from 'react';
import { integrationsApi } from '@api';
import googleWorkspace, {
  type GmailMessageSummary,
  type GoogleDocReadResult,
  type GoogleDriveFileItem,
  type GoogleSheetReadResult,
  type GoogleWorkspaceSyncSummary,
} from '@api/domains/googleWorkspace';

export type GoogleWorkspaceSyncTab = 'gmail' | 'docs' | 'sheets';

export function formatGoogleSyncCounts(s: GoogleWorkspaceSyncSummary): string {
  const e = `${s.emailsSynced} ${s.emailsSynced === 1 ? 'Gmail update' : 'Gmail updates'}`;
  const d = `${s.docsSynced} ${s.docsSynced === 1 ? 'Google Doc' : 'Google Docs'}`;
  const sh = `${s.sheetsSynced} ${s.sheetsSynced === 1 ? 'Google Sheet' : 'Google Sheets'}`;
  return `Synced ${e}, ${d}, ${sh}`;
}

export function useGoogleWorkspaceSync(params: {
  isOpen: boolean;
  nonprofitId?: string | null;
  initialTab?: GoogleWorkspaceSyncTab;
  autoSyncOnOpen?: boolean;
  onRefresh?: () => void;
  onSynced?: (summary: Record<string, unknown>) => void;
}) {
  const { isOpen, nonprofitId, initialTab = 'gmail', autoSyncOnOpen = false } = params;
  const callbacksRef = useRef({ onRefresh: params.onRefresh, onSynced: params.onSynced });
  callbacksRef.current = { onRefresh: params.onRefresh, onSynced: params.onSynced };
  const syncingRef = useRef(false);

  const [checkingConn, setCheckingConn] = useState(false);
  const [connected, setConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<GoogleWorkspaceSyncTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncSummary, setSyncSummary] = useState<GoogleWorkspaceSyncSummary | null>(null);
  const [tabLoading, setTabLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [gmailScopeGranted, setGmailScopeGranted] = useState(true);
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [docs, setDocs] = useState<GoogleDriveFileItem[]>([]);
  const [docPreview, setDocPreview] = useState<GoogleDocReadResult | null>(null);
  const [sheets, setSheets] = useState<GoogleDriveFileItem[]>([]);
  const [sheetPreview, setSheetPreview] = useState<{
    spreadsheetId: string;
    data: GoogleSheetReadResult;
  } | null>(null);

  const validOrgId =
    nonprofitId && nonprofitId !== 'unclaimed-user-dashboard' ? nonprofitId.trim() : '';

  const handleAuthorizeGoogle = useCallback(async () => {
    if (!validOrgId) {
      setError('Claim or select a nonprofit workspace before connecting Google Workspace.');
      return;
    }
    setError(null);
    setBusyId('oauth');
    try {
      const returnPath =
        typeof window !== 'undefined' ? window.location.pathname || '/dashboard' : '/dashboard';
      const url = await googleWorkspace.getGoogleAuthUrl(validOrgId, returnPath, {
        includeGmail: true,
      });
      if (!url) throw new Error('Google OAuth URL was not returned.');
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google OAuth is currently unavailable.');
    } finally {
      setBusyId(null);
    }
  }, [validOrgId]);

  const handleSyncNow = useCallback(async () => {
    if (!validOrgId || syncingRef.current) return;
    syncingRef.current = true;
    setSyncingAll(true);
    setError(null);
    try {
      const summary = await googleWorkspace.syncGoogleWorkspace(validOrgId);
      setSyncSummary(summary);
      if (summary.googleEmail) setGoogleEmail(summary.googleEmail);
      setGmailScopeGranted(summary.gmailScopeGranted);
      setStatusNote(formatGoogleSyncCounts(summary));
      callbacksRef.current.onRefresh?.();
      callbacksRef.current.onSynced?.({
        ...summary,
        synced: {
          emails: summary.emailsSynced,
          docs: summary.docsSynced,
          sheets: summary.sheetsSynced,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check Google Workspace updates.');
    } finally {
      syncingRef.current = false;
      setSyncingAll(false);
    }
  }, [validOrgId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    setActiveTab(initialTab);
    setError(null);
    setStatusNote(null);
    setSyncSummary(null);
    setDocPreview(null);
    setSheetPreview(null);
    if (!validOrgId) {
      setConnected(false);
      return undefined;
    }
    let cancelled = false;
    setCheckingConn(true);
    void Promise.resolve(googleWorkspace.checkGoogleConnection(validOrgId))
      .then((conn) => {
        if (cancelled) return;
        setConnected(Boolean(conn?.connected));
        setGoogleEmail(conn?.google_email ?? null);
        if (conn?.connected && autoSyncOnOpen) void handleSyncNow();
      })
      .catch(() => {
        if (!cancelled) setConnected(false);
      })
      .finally(() => {
        if (!cancelled) setCheckingConn(false);
      });
    return () => {
      cancelled = true;
    };
  }, [autoSyncOnOpen, handleSyncNow, initialTab, isOpen, validOrgId]);

  useEffect(() => {
    if (!isOpen || !connected || !validOrgId) return undefined;
    let cancelled = false;
    setTabLoading(true);
    setError(null);
    void (async () => {
      try {
        if (activeTab === 'gmail') {
          const res = await googleWorkspace.listGmailMessages(validOrgId);
          if (cancelled) return;
          setGmailScopeGranted(res?.gmailScopeGranted !== false);
          setGmailMessages(res?.messages ?? []);
        } else if (activeTab === 'docs') {
          const res = await googleWorkspace.listGoogleFiles(validOrgId, 'document');
          if (cancelled) return;
          setDocs(Array.isArray(res) ? res : (res?.files ?? []));
        } else {
          const res = await googleWorkspace.listGoogleFiles(validOrgId, 'spreadsheet');
          if (cancelled) return;
          setSheets(Array.isArray(res) ? res : (res?.files ?? []));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load Google Workspace items.');
        }
      } finally {
        if (!cancelled) setTabLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, connected, isOpen, validOrgId]);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Workspace action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const notifySynced = (note: string, payload: Record<string, unknown>) => {
    setStatusNote(note);
    callbacksRef.current.onRefresh?.();
    callbacksRef.current.onSynced?.(payload);
  };

  const importGmail = (msgId: string) =>
    runAction(msgId, async () => {
      const res = await googleWorkspace.importGmailMessage(validOrgId, msgId);
      notifySynced(`Synced Gmail update: ${res.subject || msgId}`, {
        ...res,
        synced: { emails: 1 },
      });
    });

  const previewDoc = (docId: string) =>
    runAction(`preview:${docId}`, async () => {
      setDocPreview(await googleWorkspace.readGoogleDoc(validOrgId, docId));
    });

  const importDoc = (docId: string) =>
    runAction(docId, async () => {
      const res = await googleWorkspace.importGoogleDoc(validOrgId, docId);
      notifySynced(`Synced Google Doc: ${res.title}`, { ...res, synced: { docs: 1 } });
    });

  const previewSheet = (sheetId: string) =>
    runAction(`preview:${sheetId}`, async () => {
      setSheetPreview({
        spreadsheetId: sheetId,
        data: await googleWorkspace.readGoogleSheet(validOrgId, sheetId),
      });
    });

  const saveSheetToFiles = (sheetId: string) =>
    runAction(`save:${sheetId}`, async () => {
      const res = await googleWorkspace.importGoogleSheet(validOrgId, sheetId);
      notifySynced(`Saved sheet to Files: ${res.title} (${res.includedRows} rows)`, {
        ...res,
        synced: { sheets: 1 },
      });
    });

  const importCanonicalRows = (sheetId: string, loaded?: GoogleSheetReadResult) =>
    runAction(`canonical:${sheetId}`, async () => {
      const sheet = loaded ?? (await googleWorkspace.readGoogleSheet(validOrgId, sheetId));
      setSheetPreview({ spreadsheetId: sheetId, data: sheet });
      if (!sheet.headers?.length || !sheet.rows?.length) {
        throw new Error('This Google Sheet has no rows to import.');
      }
      const res = await integrationsApi.commitCanonicalIntake({
        nonprofitId: validOrgId,
        provider: 'google_sheets',
        profileKey: 'spreadsheet',
        headers: sheet.headers,
        rows: sheet.rows,
      });
      if (res.error) {
        throw new Error(typeof res.error === 'string' ? res.error : 'Canonical import failed.');
      }
      notifySynced(
        `Imported ${sheet.rows.length} rows from ${sheet.title || 'Google Sheet'} to canonical record`,
        { providerName: 'Google Sheets', synced: { rows: sheet.rows.length } },
      );
    });

  return {
    checkingConn,
    connected,
    googleEmail,
    activeTab,
    setActiveTab,
    error,
    statusNote,
    syncingAll,
    syncSummary,
    tabLoading,
    busyId,
    gmailScopeGranted,
    gmailMessages,
    docs,
    docPreview,
    sheets,
    sheetPreview,
    handleAuthorizeGoogle,
    handleSyncNow,
    importGmail,
    previewDoc,
    importDoc,
    previewSheet,
    saveSheetToFiles,
    importCanonicalRows,
  };
}
