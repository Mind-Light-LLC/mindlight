import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import googleWorkspace, {
  getGoogleAuthUrl,
  exchangeGoogleToken,
  checkGoogleConnection,
  listGoogleFiles,
  readGoogleSheet,
  getGoogleForm,
  getGoogleFormResponses,
  getGoogleFormEmbedUrl,
  parseGoogleCallback,
  syncGoogleWorkspace,
  readGoogleDoc,
  importGoogleDoc,
  importGoogleSheet,
  listGmailMessages,
  importGmailMessage,
  readSyncedWorkspaceFileContent,
} from './googleWorkspace';

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn(),
    supabase: {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-123' } } }),
      },
      from: vi.fn(),
    },
  },
}));

import originalApi from '@api/client';

interface MockedApiClient {
  invoke: Mock;
  supabase: {
    auth: { getUser: Mock };
    from: Mock;
  };
}

const api = originalApi as unknown as MockedApiClient;

describe('googleWorkspace Api', () => {
  const originalWindow = global.window;

  beforeEach(() => {
    vi.clearAllMocks();

    global.window = Object.create(window);
    Object.defineProperty(window, 'location', {
      value: {
        origin: 'http://localhost:3000',
        search: '?code=auth_code_123&state=state_abc&scope=email',
      },
      writable: true,
    });
  });

  afterEach(() => {
    global.window = originalWindow;
  });

  it('getGoogleAuthUrl calls api.invoke with auth-url preserving 2-arg signature', async () => {
    api.invoke.mockResolvedValueOnce({ data: { url: 'https://auth.google.com' }, error: null });

    const url = await getGoogleAuthUrl('np-1', '/return');

    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'auth-url',
      nonprofit_id: 'np-1',
      return_url: '/return',
      origin: 'http://localhost:3000',
    });
    expect(url).toBe('https://auth.google.com');
  });

  it('getGoogleAuthUrl includes include_gmail when requested in options', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { url: 'https://auth.google.com/gmail' },
      error: null,
    });

    const url = await getGoogleAuthUrl('np-1', '/dashboard', { includeGmail: true });

    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'auth-url',
      nonprofit_id: 'np-1',
      return_url: '/dashboard',
      origin: 'http://localhost:3000',
      include_gmail: true,
    });
    expect(url).toBe('https://auth.google.com/gmail');
  });

  it('getGoogleAuthUrl handles errors correctly', async () => {
    api.invoke.mockResolvedValueOnce({ data: null, error: new Error('Failed') });
    await expect(getGoogleAuthUrl('np-1')).rejects.toThrow('Failed');
  });

  it('exchangeGoogleToken calls api.invoke with exchange-token', async () => {
    api.invoke.mockResolvedValueOnce({ data: { token: 'xyz' }, error: null });
    const data = await exchangeGoogleToken('code123', 'state123');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'exchange-token',
      code: 'code123',
      state: 'state123',
    });
    expect(data.token).toBe('xyz');
  });

  it('checkGoogleConnection returns connection data when exists', async () => {
    const selectMock = vi.fn().mockReturnThis();
    const eqMock = vi.fn().mockReturnThis();
    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: { google_email: 'test@g.com', granted_scopes: ['read'] },
    });

    api.supabase.from.mockReturnValue({
      select: selectMock,
      eq: eqMock,
      maybeSingle: maybeSingleMock,
    });

    const result = await checkGoogleConnection('np-1');

    expect(api.supabase.from).toHaveBeenCalledWith('google_workspace_connections');
    expect(eqMock).toHaveBeenCalledWith('nonprofit_id', 'np-1');
    expect(eqMock).toHaveBeenCalledWith('user_id', 'user-123');
    expect(result.connected).toBe(true);
    expect(result.google_email).toBe('test@g.com');
  });

  it('checkGoogleConnection returns false when no connected data', async () => {
    api.supabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    });
    const result = await checkGoogleConnection('np-2');
    expect(result.connected).toBe(false);
  });

  it('listGoogleFiles returns files', async () => {
    api.invoke.mockResolvedValueOnce({ data: ['file1.pdf'], error: null });
    const result = await listGoogleFiles('np-1', 'document');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'list-files',
      nonprofit_id: 'np-1',
      file_type: 'document',
    });
    expect(result).toEqual(['file1.pdf']);
  });

  it('readGoogleSheet returns data', async () => {
    api.invoke.mockResolvedValueOnce({ data: { rows: [], headers: [] }, error: null });
    const result = await readGoogleSheet('np-1', 'sheet-id', 'Sheet1');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'read-sheet',
      nonprofit_id: 'np-1',
      spreadsheet_id: 'sheet-id',
      sheet_name: 'Sheet1',
    });
    expect(result.rows).toEqual([]);
  });

  it('getGoogleForm returns form structure', async () => {
    api.invoke.mockResolvedValueOnce({ data: { questions: [] }, error: null });
    const result = await getGoogleForm('np-1', 'form-id');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'read-form-responses',
      nonprofit_id: 'np-1',
      action_type: 'get_form',
      form_id: 'form-id',
    });
    expect(result.questions).toEqual([]);
  });

  it('getGoogleFormResponses returns form responses', async () => {
    api.invoke.mockResolvedValueOnce({ data: { responses: [] }, error: null });
    const result = await getGoogleFormResponses('np-1', 'form-id');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'read-form-responses',
      nonprofit_id: 'np-1',
      action_type: 'get_responses',
      form_id: 'form-id',
    });
    expect(result.responses).toEqual([]);
  });

  it('getGoogleFormEmbedUrl formats correctly', () => {
    expect(getGoogleFormEmbedUrl(null)).toBeNull();
    expect(getGoogleFormEmbedUrl('https://docs.google.com/forms/d/123/viewform')).toBe(
      'https://docs.google.com/forms/d/123/viewform?embedded=true',
    );
  });

  it('parseGoogleCallback parses URL params correctly', () => {
    const parsed = parseGoogleCallback();
    expect(parsed.code).toBe('auth_code_123');
    expect(parsed.state).toBe('state_abc');
    expect(parsed.scopes).toBe('email');
    expect(parsed.error).toBeNull();
  });

  it('syncGoogleWorkspace invokes sync-workspace with options', async () => {
    const summary = {
      ok: true,
      syncedAt: '2026-12-08T00:00:00Z',
      googleEmail: 'ops@org.org',
      gmailScopeGranted: true,
      docsSynced: 2,
      sheetsSynced: 1,
      emailsSynced: 3,
      updates: [],
    };
    api.invoke.mockResolvedValueOnce({ data: summary, error: null });
    const res = await syncGoogleWorkspace('np-1', { maxItemsPerSource: 10, forceFull: true });
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'sync-workspace',
      nonprofit_id: 'np-1',
      max_items_per_source: 10,
      force_full: true,
    });
    expect(res).toEqual(summary);
  });

  it('readGoogleDoc and importGoogleDoc invoke read-doc and import-doc', async () => {
    api.invoke.mockResolvedValueOnce({
      data: {
        documentId: 'doc-1',
        title: 'Board Minutes',
        mimeType: 'application/vnd.google-apps.document',
        modifiedTime: '2026-12-08T00:00:00Z',
        webViewLink: 'https://docs.google.com/document/d/doc-1/edit',
        contentText: 'Minutes text',
        charCount: 12,
      },
      error: null,
    });
    const doc = await readGoogleDoc('np-1', 'doc-1');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'read-doc',
      nonprofit_id: 'np-1',
      document_id: 'doc-1',
    });
    expect(doc.contentText).toBe('Minutes text');

    api.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        documentId: 'doc-1',
        title: 'Board Minutes',
        webViewLink: 'https://docs.google.com/document/d/doc-1/edit',
        workspaceFileId: 'wf-1',
        chunksWritten: 2,
      },
      error: null,
    });
    const imported = await importGoogleDoc('np-1', 'doc-1', {
      discipline: 'development',
      folder: 'grant-proposals',
    });
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'import-doc',
      nonprofit_id: 'np-1',
      document_id: 'doc-1',
      discipline: 'development',
      folder: 'grant-proposals',
    });
    expect(imported.workspaceFileId).toBe('wf-1');
  });

  it('importGoogleSheet invokes import-sheet with sheet_name and filing options', async () => {
    api.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        spreadsheetId: 'sheet-1',
        title: 'FY26 Budget',
        sheetName: 'Summary',
        webViewLink: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
        totalRows: 12,
        includedRows: 12,
        strippedPiiColumns: [],
        workspaceFileId: 'wf-sheet-1',
        chunksWritten: 1,
      },
      error: null,
    });
    const res = await importGoogleSheet('np-1', 'sheet-1', {
      sheetName: 'Summary',
      discipline: 'finances',
    });
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'import-sheet',
      nonprofit_id: 'np-1',
      spreadsheet_id: 'sheet-1',
      sheet_name: 'Summary',
      discipline: 'finances',
    });
    expect(res.workspaceFileId).toBe('wf-sheet-1');
  });

  it('listGmailMessages and importGmailMessage invoke Gmail actions', async () => {
    api.invoke.mockResolvedValueOnce({
      data: {
        gmailScopeGranted: true,
        messages: [
          {
            id: 'msg-1',
            threadId: 'th-1',
            subject: 'Grant Award Notice',
            from: 'funder@foundation.org',
            date: '2026-12-08',
            snippet: 'Congratulations on your award.',
            webViewLink: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
          },
        ],
      },
      error: null,
    });
    const listed = await listGmailMessages('np-1', { query: 'grant', maxResults: 15 });
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'list-gmail-messages',
      nonprofit_id: 'np-1',
      query: 'grant',
      max_results: 15,
    });
    expect(listed.messages).toHaveLength(1);

    api.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        messageId: 'msg-1',
        subject: 'Grant Award Notice',
        from: 'funder@foundation.org',
        date: '2026-12-08',
        workspaceFileId: 'wf-msg-1',
        chunksWritten: 1,
        webViewLink: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
      },
      error: null,
    });
    const imported = await importGmailMessage('np-1', 'msg-1', { discipline: 'development' });
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'import-gmail-message',
      nonprofit_id: 'np-1',
      message_id: 'msg-1',
      discipline: 'development',
    });
    expect(imported.workspaceFileId).toBe('wf-msg-1');
  });

  it('readSyncedWorkspaceFileContent invokes read-synced-content and default export exposes new helpers', async () => {
    api.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        workspaceFileId: 'wf-123',
        title: 'Grant Award Notice',
        mimeType: 'message/rfc822',
        sourceSystem: 'google_workspace',
        storagePath: 'gmail://msg-1',
        publicUrl: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
        updatedAt: '2026-12-08T00:00:00Z',
        contentText: 'Subject: Grant Award Notice\n\nCongratulations!',
        chunkCount: 1,
      },
      error: null,
    });
    const content = await readSyncedWorkspaceFileContent('np-1', 'wf-123');
    expect(api.invoke).toHaveBeenCalledWith('google-api', {
      action: 'read-synced-content',
      nonprofit_id: 'np-1',
      workspace_file_id: 'wf-123',
    });
    expect(content.contentText).toContain('Congratulations!');
    expect(googleWorkspace.syncGoogleWorkspace).toBe(syncGoogleWorkspace);
    expect(googleWorkspace.readSyncedWorkspaceFileContent).toBe(readSyncedWorkspaceFileContent);
  });
});
