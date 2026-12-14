import type { LibraryItem } from '@api';

const SYNCED_MIMES = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.spreadsheet',
  'message/rfc822',
]);

export function isSyncedGoogleWorkspaceItem(
  item: Pick<LibraryItem, 'mimeType' | 'url'>,
  safeFileUrl?: string | null,
): boolean {
  const mime = (item.mimeType ?? '').trim().toLowerCase();
  if (SYNCED_MIMES.has(mime)) return true;
  const candidate = safeFileUrl ?? item.url;
  if (!candidate) return false;
  try {
    const host = new URL(candidate).hostname.toLowerCase();
    return (
      host === 'docs.google.com' ||
      host.endsWith('.docs.google.com') ||
      host === 'mail.google.com' ||
      host.endsWith('.mail.google.com')
    );
  } catch {
    return false;
  }
}

export function extractWorkspaceFileId(rawId: string): string {
  return rawId.replace(/^(?:workspace_file|chat_upload|program_artifact|wf)[-_:+]/i, '').trim();
}

export interface ParsedSyncedEmail {
  subject: string;
  from: string | null;
  date: string | null;
  attachments: string | null;
  body: string;
}

export function parseSyncedEmailContent(raw: string, fallbackTitle: string): ParsedSyncedEmail {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const headers: Record<string, string> = {};
  let bodyStart = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      bodyStart = i + 1;
      if (Object.keys(headers).length > 0) break;
      continue;
    }
    const m = /^(Subject|From|To|Date|Attachments?):\s*(.*)$/i.exec(line);
    if (m) {
      headers[m[1].toLowerCase().replace(/s$/, '')] = m[2].trim();
      bodyStart = i + 1;
    } else {
      break;
    }
  }
  const body =
    Object.keys(headers).length > 0 ? lines.slice(bodyStart).join('\n').trim() : raw.trim();
  return {
    subject: headers.subject || fallbackTitle,
    from: headers.from || null,
    date: headers.date || null,
    attachments: headers.attachment || null,
    body,
  };
}

export interface ParsedSanitizedSheet {
  columns: string[];
  governanceNote: string | null;
  rows: Array<Record<string, string>>;
}

export function parseSanitizedSheetContent(raw: string): ParsedSanitizedSheet {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  let columns: string[] = [];
  let governanceNote: string | null = null;
  const rows: Array<Record<string, string>> = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('Columns:')) {
      const list = trimmed.slice('Columns:'.length).trim();
      if (list && list !== 'none') {
        columns = list
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
      }
    } else if (trimmed.startsWith('Governance note:')) {
      governanceNote = trimmed;
    } else if (/^Row \d+:\s*/.test(trimmed)) {
      const payload = trimmed.replace(/^Row \d+:\s*/, '');
      const rec: Record<string, string> = {};
      for (const part of payload.split(' | ')) {
        const matchedCol = columns.find((c) => part.startsWith(`${c}: `));
        if (matchedCol) {
          rec[matchedCol] = part.slice(matchedCol.length + 2).trim();
          continue;
        }
        const idx = part.indexOf(': ');
        if (idx > 0) {
          const col = part.slice(0, idx).trim();
          rec[col] = part.slice(idx + 2).trim();
          if (!columns.includes(col)) columns.push(col);
        }
      }
      if (Object.keys(rec).length > 0) rows.push(rec);
    }
  }
  return { columns, governanceNote, rows };
}
