import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { GoogleWorkspaceSyncModal } from './GoogleWorkspaceSyncModal';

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

describe('GoogleWorkspaceSyncModal', () => {
  beforeEach(() => {
    resetOverlayRuntime();
    vi.clearAllMocks();
    mocks.listGmailMessages.mockResolvedValue({ gmailScopeGranted: true, messages: [] });
    mocks.listGoogleFiles.mockResolvedValue({ files: [] });
  });

  it('shows authorize screen when disconnected and navigates to Google OAuth with includeGmail', async () => {
    mocks.checkGoogleConnection.mockResolvedValueOnce({ connected: false });
    mocks.getGoogleAuthUrl.mockResolvedValueOnce('https://accounts.google.com/o/oauth2/auth?x=1');

    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      value: { pathname: '/dashboard', href: 'http://localhost:3000/dashboard' },
      writable: true,
    });

    try {
      render(<GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} />);

      expect(await screen.findByTestId('gws-authorize-screen')).toHaveTextContent(
        'Authorize Google Workspace (Gmail, Docs & Sheets)',
      );
      fireEvent.click(screen.getByTestId('gws-connect-account-btn'));

      await waitFor(() => {
        expect(mocks.getGoogleAuthUrl).toHaveBeenCalledWith('np-1', '/dashboard', {
          includeGmail: true,
        });
      });
      expect(window.location.href).toBe('https://accounts.google.com/o/oauth2/auth?x=1');
    } finally {
      Object.defineProperty(window, 'location', { value: origLocation, writable: true });
    }
  });

  it('renders clear error state when OAuth authorization fails', async () => {
    mocks.checkGoogleConnection.mockResolvedValueOnce({ connected: false });
    mocks.getGoogleAuthUrl.mockRejectedValueOnce(new Error('Google OAuth client not configured'));

    render(<GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('gws-connect-account-btn'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Google OAuth client not configured',
    );
  });

  it('runs Check for Updates Now and displays live update summary and clickable updates feed', async () => {
    mocks.checkGoogleConnection.mockResolvedValueOnce({
      connected: true,
      google_email: 'director@hope.org',
    });
    mocks.syncGoogleWorkspace.mockResolvedValueOnce({
      ok: true,
      syncedAt: '2026-12-08T10:00:00Z',
      googleEmail: 'director@hope.org',
      gmailScopeGranted: true,
      docsSynced: 2,
      sheetsSynced: 1,
      emailsSynced: 3,
      updates: [
        {
          workspaceFileId: 'wf-1',
          sourceKind: 'gmail',
          sourceRecordId: 'msg-1',
          title: 'FY26 Grant Award Confirmation',
          summary: 'Awarded $50,000 unrestricted support',
          updatedAt: '2026-12-08T10:00:00Z',
          webViewLink: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
        },
      ],
    });
    const onSynced = vi.fn();

    render(
      <GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} onSynced={onSynced} />,
    );

    expect(await screen.findByTestId('gws-connected-email')).toHaveTextContent('director@hope.org');
    fireEvent.click(screen.getByTestId('gws-sync-now-btn'));

    expect(await screen.findByTestId('gws-sync-status')).toHaveTextContent(
      'Synced 3 Gmail updates, 2 Google Docs, 1 Google Sheet',
    );
    expect(screen.getByTestId('gws-updates-feed')).toHaveTextContent(
      'FY26 Grant Award Confirmation',
    );
    expect(onSynced).toHaveBeenCalledWith(
      expect.objectContaining({ emailsSynced: 3, docsSynced: 2, sheetsSynced: 1 }),
    );
  });

  it('prompts for Gmail read-only scope when missing and syncs individual Gmail, Docs, and Sheets items', async () => {
    mocks.checkGoogleConnection.mockResolvedValue({
      connected: true,
      google_email: 'ops@hope.org',
    });
    mocks.listGmailMessages.mockResolvedValueOnce({ gmailScopeGranted: false, messages: [] });

    const { unmount } = render(
      <GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} />,
    );
    expect(await screen.findByTestId('gws-gmail-scope-prompt')).toBeInTheDocument();
    expect(screen.getByTestId('gws-grant-gmail-btn')).toHaveTextContent(
      'Grant Gmail Read-Only Access',
    );
    unmount();

    mocks.listGmailMessages.mockResolvedValueOnce({
      gmailScopeGranted: true,
      messages: [
        {
          id: 'm-9',
          threadId: 't-9',
          subject: 'LOI Feedback',
          from: 'program@funder.org',
          date: 'Dec 8, 2026',
          snippet: 'Please submit full proposal by Jan 15.',
          webViewLink: 'https://mail.google.com/mail/u/0/#inbox/m-9',
        },
      ],
    });
    mocks.importGmailMessage.mockResolvedValueOnce({
      ok: true,
      messageId: 'm-9',
      subject: 'LOI Feedback',
      from: 'program@funder.org',
      date: 'Dec 8, 2026',
      workspaceFileId: 'wf-m9',
      chunksWritten: 1,
      webViewLink: 'https://mail.google.com/mail/u/0/#inbox/m-9',
    });
    mocks.listGoogleFiles.mockImplementation((_np: string, kind: string) =>
      Promise.resolve({
        files:
          kind === 'document'
            ? [{ id: 'doc-7', name: 'Case for Support' }]
            : [{ id: 'sh-3', name: 'Donor Tracker' }],
      }),
    );
    mocks.readGoogleDoc.mockResolvedValueOnce({
      documentId: 'doc-7',
      title: 'Case for Support',
      mimeType: 'application/vnd.google-apps.document',
      modifiedTime: null,
      webViewLink: 'https://docs.google.com/document/d/doc-7/edit',
      contentText: 'Community youth mentorship outcomes.',
      charCount: 36,
    });
    mocks.importGoogleDoc.mockResolvedValueOnce({
      ok: true,
      documentId: 'doc-7',
      title: 'Case for Support',
      webViewLink: 'https://docs.google.com/document/d/doc-7/edit',
      workspaceFileId: 'wf-doc7',
      chunksWritten: 1,
    });
    mocks.readGoogleSheet.mockResolvedValue({
      title: 'Donor Tracker',
      sheetName: 'Gifts',
      headers: ['Donor', 'Amount'],
      rows: [{ Donor: 'Ada Lovelace', Amount: '500' }],
      totalRows: 1,
    });
    mocks.importGoogleSheet.mockResolvedValueOnce({
      ok: true,
      spreadsheetId: 'sh-3',
      title: 'Donor Tracker',
      sheetName: 'Gifts',
      webViewLink: 'https://docs.google.com/spreadsheets/d/sh-3/edit',
      totalRows: 1,
      includedRows: 1,
      strippedPiiColumns: [],
      workspaceFileId: 'wf-sh3',
      chunksWritten: 1,
    });
    mocks.commitCanonicalIntake.mockResolvedValueOnce({ data: { ok: true }, error: null });

    render(<GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} />);

    const gmailRow = await screen.findByTestId('gws-gmail-row-m-9');
    expect(gmailRow).toHaveTextContent('LOI Feedback');
    fireEvent.click(screen.getByRole('button', { name: 'Sync to Workspace' }));
    expect(await screen.findByTestId('gws-sync-status')).toHaveTextContent(
      'Synced Gmail update: LOI Feedback',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Google Docs' }));
    expect(await screen.findByTestId('gws-doc-row-doc-7')).toHaveTextContent('Case for Support');
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    expect(await screen.findByTestId('gws-doc-preview')).toHaveTextContent(
      'Community youth mentorship outcomes.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sync Doc' }));
    expect(await screen.findByTestId('gws-sync-status')).toHaveTextContent(
      'Synced Google Doc: Case for Support',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Google Sheets' }));
    expect(await screen.findByTestId('gws-sheet-row-sh-3')).toHaveTextContent('Donor Tracker');
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    expect(await screen.findByTestId('gws-sheet-preview')).toHaveTextContent('Ada Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'Save Sheet to Files' }));
    expect(await screen.findByTestId('gws-sync-status')).toHaveTextContent(
      'Saved sheet to Files: Donor Tracker (1 rows)',
    );
    fireEvent.click(screen.getByRole('button', { name: /Import Rows to Canonical Record/i }));
    await waitFor(() => {
      expect(mocks.commitCanonicalIntake).toHaveBeenCalledWith({
        nonprofitId: 'np-1',
        provider: 'google_sheets',
        profileKey: 'spreadsheet',
        headers: ['Donor', 'Amount'],
        rows: [{ Donor: 'Ada Lovelace', Amount: '500' }],
      });
    });
  });

  it('declares hidden row count when sheet preview exceeds sample cap', async () => {
    mocks.checkGoogleConnection.mockResolvedValueOnce({
      connected: true,
      google_email: 'ops@hope.org',
    });
    mocks.listGoogleFiles.mockImplementation((_np: string, kind: string) =>
      Promise.resolve({
        files: kind === 'spreadsheet' ? [{ id: 'sh-many', name: 'Full Ledger' }] : [],
      }),
    );
    mocks.readGoogleSheet.mockResolvedValueOnce({
      title: 'Full Ledger',
      sheetName: 'Q4',
      headers: ['Donor'],
      rows: [
        { Donor: 'Row 1' },
        { Donor: 'Row 2' },
        { Donor: 'Row 3' },
        { Donor: 'Row 4' },
        { Donor: 'Row 5' },
        { Donor: 'Row 6' },
        { Donor: 'Row 7' },
      ],
      totalRows: 7,
    });

    render(<GoogleWorkspaceSyncModal isOpen nonprofitId="np-1" onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Google Sheets' }));
    await screen.findByTestId('gws-sheet-row-sh-many');
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));

    expect(await screen.findByTestId('gws-sheet-preview-overflow')).toHaveTextContent(
      'Showing 5 of 7 rows (2 more rows included when saving or importing).',
    );
  });
});
