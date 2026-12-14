// Google Workspace API utilities
// Handles OAuth flow, token management, and read-only sync/import calls

import api from '@api/client';

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

export type GoogleAuthUrlOptions = { includeGmail?: boolean };
export type GoogleImportTargetOptions = { discipline?: string | null; folder?: string | null };
export type GoogleSheetImportOptions = GoogleImportTargetOptions & { sheetName?: string | null };
export type GoogleDriveListResult = { files?: GoogleDriveFileItem[] };
export type GmailMessageListResult = {
  gmailScopeGranted: boolean;
  messages: GmailMessageSummary[];
};

export interface GoogleTokenExchangeResult {
  success?: boolean;
  email?: string | null;
  google_email?: string | null;
  return_url?: string | null;
  token?: string;
}
export interface GoogleConnectionStatus {
  connected: boolean;
  google_email?: string | null;
  granted_scopes?: string | string[] | null;
  connected_at?: string | null;
  last_used_at?: string | null;
}
export interface GoogleDriveFileItem {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string | null;
  webViewLink?: string | null;
}
export interface GoogleSheetReadResult {
  title?: string;
  sheetName?: string;
  headers: string[];
  rows: Array<Record<string, string>>;
  data?: Array<Record<string, string>>;
  totalRows?: number;
  availableSheets?: Array<string | undefined>;
}
export interface GoogleFormQuestionItem {
  title?: string;
  type: 'multiple_choice' | 'text' | 'scale' | 'other';
  required: boolean;
}
export interface GoogleFormStructureResult {
  title?: string;
  description?: string;
  responderUri?: string;
  questions: GoogleFormQuestionItem[];
}
export interface GoogleFormResponsesResult {
  headers?: Array<string | undefined>;
  rows?: Array<Record<string, string>>;
  responses?: unknown[];
  totalResponses?: number;
}
export interface GoogleCallbackParams {
  code: string | null;
  state: string | null;
  error: string | null;
  scopes: string | null;
}
export interface GoogleWorkspaceUpdateItem {
  workspaceFileId: string;
  sourceKind: 'gmail' | 'google_doc' | 'google_sheet';
  sourceRecordId: string;
  title: string;
  summary: string;
  updatedAt: string;
  webViewLink: string | null;
  sender?: string | null;
}
export interface GoogleWorkspaceSyncSummary {
  ok: boolean;
  syncedAt: string;
  googleEmail: string | null;
  gmailScopeGranted: boolean;
  docsSynced: number;
  sheetsSynced: number;
  emailsSynced: number;
  updates: GoogleWorkspaceUpdateItem[];
}
export interface GoogleDocReadResult {
  documentId: string;
  title: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  contentText: string;
  charCount: number;
}
export interface GoogleDocImportResult {
  ok: boolean;
  documentId: string;
  title: string;
  webViewLink: string | null;
  workspaceFileId: string;
  chunksWritten: number;
}
export interface GoogleSheetImportResult {
  ok: boolean;
  spreadsheetId: string;
  title: string;
  sheetName: string;
  webViewLink: string;
  totalRows: number;
  includedRows: number;
  strippedPiiColumns: string[];
  workspaceFileId: string;
  chunksWritten: number;
}
export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  webViewLink: string;
}
export interface GmailMessageImportResult {
  ok: boolean;
  messageId: string;
  subject: string;
  from: string;
  date: string;
  workspaceFileId: string;
  chunksWritten: number;
  webViewLink: string;
}
export interface SyncedWorkspaceFileContentResult {
  ok: boolean;
  workspaceFileId: string;
  title: string;
  mimeType: string | null;
  sourceSystem: string | null;
  storagePath: string | null;
  publicUrl: string | null;
  updatedAt: string | null;
  contentText: string;
  chunkCount: number;
}

async function call<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await api.invoke('google-api', { action, ...payload });
  if (error) throw error;
  return data as T;
}

const targetOpts = (opts?: GoogleImportTargetOptions): Record<string, unknown> => ({
  ...(opts?.discipline !== undefined ? { discipline: opts.discipline } : {}),
  ...(opts?.folder !== undefined ? { folder: opts.folder } : {}),
});

export async function getGoogleAuthUrl(
  nonprofitId: string,
  returnUrl = '/dashboard',
  opts?: GoogleAuthUrlOptions,
): Promise<string> {
  const res = await call<{ url: string }>('auth-url', {
    nonprofit_id: nonprofitId,
    return_url: returnUrl,
    origin: window.location.origin,
    ...(opts?.includeGmail !== undefined ? { include_gmail: opts.includeGmail } : {}),
  });
  return res.url;
}

export const exchangeGoogleToken = (code: string, state: string | null) =>
  call<GoogleTokenExchangeResult>('exchange-token', { code, state });

export async function checkGoogleConnection(nonprofitId: string): Promise<GoogleConnectionStatus> {
  try {
    const {
      data: { user },
    } = await api.supabase.auth.getUser();
    if (!user?.id) return { connected: false };
    const { data } = await api.supabase
      .from('google_workspace_connections')
      .select('google_email, granted_scopes, connected_at, last_used_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('user_id', user.id)
      .maybeSingle();
    const row = data as Omit<GoogleConnectionStatus, 'connected'> | null;
    return row ? { connected: true, ...row } : { connected: false };
  } catch {
    return { connected: false };
  }
}

export const listGoogleFiles = (nonprofitId: string, fileType = 'all') =>
  call<GoogleDriveListResult>('list-files', { nonprofit_id: nonprofitId, file_type: fileType });

export const readGoogleSheet = (
  nonprofitId: string,
  spreadsheetId: string,
  sheetName: string | null = null,
) =>
  call<GoogleSheetReadResult>('read-sheet', {
    nonprofit_id: nonprofitId,
    spreadsheet_id: spreadsheetId,
    sheet_name: sheetName,
  });

export const getGoogleForm = (nonprofitId: string, formId: string) =>
  call<GoogleFormStructureResult>('read-form-responses', {
    nonprofit_id: nonprofitId,
    action_type: 'get_form',
    form_id: formId,
  });

export const getGoogleFormResponses = (nonprofitId: string, formId: string) =>
  call<GoogleFormResponsesResult>('read-form-responses', {
    nonprofit_id: nonprofitId,
    action_type: 'get_responses',
    form_id: formId,
  });

export const getGoogleFormEmbedUrl = (uri: string | null | undefined): string | null =>
  uri ? `${uri}?embedded=true` : null;

export function parseGoogleCallback(): GoogleCallbackParams {
  const p = new URLSearchParams(window.location.search);
  return {
    code: p.get('code'),
    state: p.get('state'),
    error: p.get('error'),
    scopes: p.get('scope'),
  };
}

export const syncGoogleWorkspace = (
  nonprofitId: string,
  opts?: { maxItemsPerSource?: number; forceFull?: boolean },
) =>
  call<GoogleWorkspaceSyncSummary>('sync-workspace', {
    nonprofit_id: nonprofitId,
    ...(opts?.maxItemsPerSource !== undefined
      ? { max_items_per_source: opts.maxItemsPerSource }
      : {}),
    ...(opts?.forceFull !== undefined ? { force_full: opts.forceFull } : {}),
  });

export const readGoogleDoc = (nonprofitId: string, documentId: string) =>
  call<GoogleDocReadResult>('read-doc', { nonprofit_id: nonprofitId, document_id: documentId });

export const importGoogleDoc = (
  nonprofitId: string,
  documentId: string,
  opts?: GoogleImportTargetOptions,
) =>
  call<GoogleDocImportResult>('import-doc', {
    nonprofit_id: nonprofitId,
    document_id: documentId,
    ...targetOpts(opts),
  });

export const importGoogleSheet = (
  nonprofitId: string,
  spreadsheetId: string,
  opts?: GoogleSheetImportOptions,
) =>
  call<GoogleSheetImportResult>('import-sheet', {
    nonprofit_id: nonprofitId,
    spreadsheet_id: spreadsheetId,
    ...(opts?.sheetName !== undefined ? { sheet_name: opts.sheetName } : {}),
    ...targetOpts(opts),
  });

export const listGmailMessages = (
  nonprofitId: string,
  opts?: { query?: string; maxResults?: number },
) =>
  call<GmailMessageListResult>('list-gmail-messages', {
    nonprofit_id: nonprofitId,
    ...(opts?.query !== undefined ? { query: opts.query } : {}),
    ...(opts?.maxResults !== undefined ? { max_results: opts.maxResults } : {}),
  });

export const importGmailMessage = (
  nonprofitId: string,
  messageId: string,
  opts?: GoogleImportTargetOptions,
) =>
  call<GmailMessageImportResult>('import-gmail-message', {
    nonprofit_id: nonprofitId,
    message_id: messageId,
    ...targetOpts(opts),
  });

export const readSyncedWorkspaceFileContent = (nonprofitId: string, workspaceFileId: string) =>
  call<SyncedWorkspaceFileContentResult>('read-synced-content', {
    nonprofit_id: nonprofitId,
    workspace_file_id: workspaceFileId,
  });

export default {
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
  GOOGLE_CLIENT_ID,
};
