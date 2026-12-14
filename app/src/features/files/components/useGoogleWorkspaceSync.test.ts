import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { formatGoogleSyncCounts, useGoogleWorkspaceSync } from './useGoogleWorkspaceSync';

const mocks = vi.hoisted(() => ({
  checkGoogleConnection: vi.fn(),
  getGoogleAuthUrl: vi.fn(),
  syncGoogleWorkspace: vi.fn(),
  listGmailMessages: vi.fn(),
  importGmailMessage: vi.fn(),
  listGoogleFiles: vi.fn(),
  readGoogleDoc: vi.fn(),
  importGoogleDoc: vi.fn(),
  readGoogleSheet: vi.fn(),
  importGoogleSheet: vi.fn(),
  commitCanonicalIntake: vi.fn(),
}));

vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    checkGoogleConnection: mocks.checkGoogleConnection,
    getGoogleAuthUrl: mocks.getGoogleAuthUrl,
    syncGoogleWorkspace: mocks.syncGoogleWorkspace,
    listGmailMessages: mocks.listGmailMessages,
    importGmailMessage: mocks.importGmailMessage,
    listGoogleFiles: mocks.listGoogleFiles,
    readGoogleDoc: mocks.readGoogleDoc,
    importGoogleDoc: mocks.importGoogleDoc,
    readGoogleSheet: mocks.readGoogleSheet,
    importGoogleSheet: mocks.importGoogleSheet,
  },
}));

vi.mock('@api', () => ({
  integrationsApi: {
    commitCanonicalIntake: mocks.commitCanonicalIntake,
  },
}));

describe('useGoogleWorkspaceSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listGmailMessages.mockResolvedValue({ gmailScopeGranted: true, messages: [] });
    mocks.listGoogleFiles.mockResolvedValue({ files: [] });
  });

  it('formats singular and plural sync counts cleanly', () => {
    expect(
      formatGoogleSyncCounts({
        ok: true,
        syncedAt: '2026-12-09T00:00:00Z',
        googleEmail: 'ed@hope.org',
        gmailScopeGranted: true,
        emailsSynced: 1,
        docsSynced: 1,
        sheetsSynced: 1,
        updates: [],
      }),
    ).toBe('Synced 1 Gmail update, 1 Google Doc, 1 Google Sheet');
    expect(
      formatGoogleSyncCounts({
        ok: true,
        syncedAt: '2026-12-09T00:00:00Z',
        googleEmail: 'ed@hope.org',
        gmailScopeGranted: true,
        emailsSynced: 0,
        docsSynced: 2,
        sheetsSynced: 3,
        updates: [],
      }),
    ).toBe('Synced 0 Gmail updates, 2 Google Docs, 3 Google Sheets');
  });

  it('blocks authorization when nonprofit context is unclaimed', async () => {
    const { result } = renderHook(() =>
      useGoogleWorkspaceSync({ isOpen: true, nonprofitId: 'unclaimed-user-dashboard' }),
    );

    await act(async () => {
      await result.current.handleAuthorizeGoogle();
    });
    expect(result.current.connected).toBe(false);
    expect(result.current.error).toBe(
      'Claim or select a nonprofit workspace before connecting Google Workspace.',
    );
  });

  it('auto-syncs on open when connected and handles canonical import validation and success', async () => {
    mocks.checkGoogleConnection.mockResolvedValueOnce({
      connected: true,
      google_email: 'finance@hope.org',
    });
    mocks.syncGoogleWorkspace.mockResolvedValueOnce({
      ok: true,
      syncedAt: '2026-12-09T01:00:00Z',
      googleEmail: 'finance@hope.org',
      gmailScopeGranted: true,
      emailsSynced: 1,
      docsSynced: 0,
      sheetsSynced: 1,
      updates: [],
    });
    const onRefresh = vi.fn();
    const onSynced = vi.fn();

    const { result } = renderHook(() =>
      useGoogleWorkspaceSync({
        isOpen: true,
        nonprofitId: 'np-42',
        autoSyncOnOpen: true,
        onRefresh,
        onSynced,
      }),
    );

    await waitFor(() => {
      expect(result.current.connected).toBe(true);
      expect(result.current.statusNote).toBe(
        'Synced 1 Gmail update, 0 Google Docs, 1 Google Sheet',
      );
    });
    expect(onRefresh).toHaveBeenCalled();
    expect(onSynced).toHaveBeenCalled();

    await act(async () => {
      await result.current.importCanonicalRows('sh-empty', {
        title: 'Empty Sheet',
        sheetName: 'Sheet1',
        headers: [],
        rows: [],
        totalRows: 0,
      });
    });
    expect(result.current.error).toBe('This Google Sheet has no rows to import.');

    mocks.commitCanonicalIntake.mockResolvedValueOnce({ data: { ok: true }, error: null });
    await act(async () => {
      await result.current.importCanonicalRows('sh-valid', {
        title: 'Donations',
        sheetName: 'Gifts',
        headers: ['Donor', 'Amount'],
        rows: [{ Donor: 'Grace Hopper', Amount: '250' }],
        totalRows: 1,
      });
    });
    expect(result.current.error).toBeNull();
    expect(result.current.statusNote).toBe('Imported 1 rows from Donations to canonical record');
  });
});
