import { describe, expect, it } from 'vitest';
import {
  extractWorkspaceFileId,
  isSyncedGoogleWorkspaceItem,
  parseSanitizedSheetContent,
  parseSyncedEmailContent,
} from './syncedGooglePreviewParser';

describe('syncedGooglePreviewParser', () => {
  it('identifies synced Google Workspace items by MIME type or Google hostname', () => {
    expect(
      isSyncedGoogleWorkspaceItem({
        mimeType: 'application/vnd.google-apps.document',
        url: 'https://example.com/file',
      }),
    ).toBe(true);
    expect(
      isSyncedGoogleWorkspaceItem({
        mimeType: 'text/plain',
        url: 'https://docs.google.com/spreadsheets/d/123/edit',
      }),
    ).toBe(true);
    expect(
      isSyncedGoogleWorkspaceItem({
        mimeType: 'text/plain',
        url: 'https://mail.google.com/mail/u/0/#inbox/abc',
      }),
    ).toBe(true);
    expect(
      isSyncedGoogleWorkspaceItem({
        mimeType: 'application/pdf',
        url: 'https://storage.mindlight.studio/report.pdf',
      }),
    ).toBe(false);
    expect(isSyncedGoogleWorkspaceItem({ mimeType: '', url: 'not a valid url' })).toBe(false);
  });

  it('strips workspace file source prefixes cleanly', () => {
    expect(extractWorkspaceFileId('workspace_file:uuid-1')).toBe('uuid-1');
    expect(extractWorkspaceFileId('chat_upload-uuid-2')).toBe('uuid-2');
    expect(extractWorkspaceFileId('wf+uuid-3')).toBe('uuid-3');
    expect(extractWorkspaceFileId('plain-id')).toBe('plain-id');
  });

  it('parses synced email headers and falls back when raw text has no headers', () => {
    const parsed = parseSyncedEmailContent(
      'Subject: Q4 Report\r\nFrom: director@hope.org\r\nDate: Dec 9, 2026\r\nAttachments: budget.pdf\r\n\r\nHello team,\r\nAttached is Q4.',
      'Fallback Subject',
    );
    expect(parsed).toEqual({
      subject: 'Q4 Report',
      from: 'director@hope.org',
      date: 'Dec 9, 2026',
      attachments: 'budget.pdf',
      body: 'Hello team,\nAttached is Q4.',
    });

    const plain = parseSyncedEmailContent('Just a raw body without headers.', 'Fallback Title');
    expect(plain).toEqual({
      subject: 'Fallback Title',
      from: null,
      date: null,
      attachments: null,
      body: 'Just a raw body without headers.',
    });
  });

  it('parses sanitized Google Sheet columns, governance note, and rows', () => {
    const sheet = parseSanitizedSheetContent(
      [
        'Columns: Program, Budget',
        'Governance note: Stripped 1 PII column before workspace storage.',
        'Row 1: Program: Youth Arts | Budget: $45,000',
        'Row 2: Program: Food Pantry | Budget: $80,000',
      ].join('\n'),
    );
    expect(sheet.columns).toEqual(['Program', 'Budget']);
    expect(sheet.governanceNote).toBe(
      'Governance note: Stripped 1 PII column before workspace storage.',
    );
    expect(sheet.rows).toEqual([
      { Program: 'Youth Arts', Budget: '$45,000' },
      { Program: 'Food Pantry', Budget: '$80,000' },
    ]);

    const inferred = parseSanitizedSheetContent('Columns: none\nRow 1: Region: West | Count: 12');
    expect(inferred.columns).toEqual(['Region', 'Count']);
    expect(inferred.rows).toEqual([{ Region: 'West', Count: '12' }]);
  });
});
