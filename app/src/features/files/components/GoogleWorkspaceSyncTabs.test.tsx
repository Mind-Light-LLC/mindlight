import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GmailUpdatesTab, GoogleDocsTab, GoogleSheetsTab } from './GoogleWorkspaceSyncTabs';

describe('GoogleWorkspaceSyncTabs', () => {
  it('renders Gmail loading, missing-scope, empty, and message list states', () => {
    const onGrantGmail = vi.fn();
    const onImportMessage = vi.fn();

    const { rerender } = render(
      <GmailUpdatesTab
        loading
        gmailScopeGranted
        messages={[]}
        busyId={null}
        onGrantGmail={onGrantGmail}
        onImportMessage={onImportMessage}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading Gmail updates...');

    rerender(
      <GmailUpdatesTab
        loading={false}
        gmailScopeGranted={false}
        messages={[]}
        busyId={null}
        onGrantGmail={onGrantGmail}
        onImportMessage={onImportMessage}
      />,
    );
    fireEvent.click(screen.getByTestId('gws-grant-gmail-btn'));
    expect(onGrantGmail).toHaveBeenCalledTimes(1);

    rerender(
      <GmailUpdatesTab
        loading={false}
        gmailScopeGranted
        messages={[]}
        busyId={null}
        onGrantGmail={onGrantGmail}
        onImportMessage={onImportMessage}
      />,
    );
    expect(screen.getByText('No recent Gmail messages found.')).toBeInTheDocument();

    rerender(
      <GmailUpdatesTab
        loading={false}
        gmailScopeGranted
        messages={[
          {
            id: 'm1',
            threadId: 't1',
            subject: '',
            from: 'grants@funder.org',
            date: 'Dec 9, 2026',
            snippet: 'Award letter enclosed.',
            webViewLink: 'https://mail.google.com/mail/u/0/#inbox/m1',
          },
        ]}
        busyId={null}
        onGrantGmail={onGrantGmail}
        onImportMessage={onImportMessage}
      />,
    );
    expect(screen.getByTestId('gws-gmail-row-m1')).toHaveTextContent('(No subject)');
    fireEvent.click(screen.getByRole('button', { name: 'Sync to Workspace' }));
    expect(onImportMessage).toHaveBeenCalledWith('m1');
  });

  it('renders Google Docs loading, empty, preview, and sync actions', () => {
    const onPreviewDoc = vi.fn();
    const onImportDoc = vi.fn();

    const { rerender } = render(
      <GoogleDocsTab
        loading
        docs={[]}
        docPreview={null}
        busyId={null}
        onPreviewDoc={onPreviewDoc}
        onImportDoc={onImportDoc}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading Google Docs...');

    rerender(
      <GoogleDocsTab
        loading={false}
        docs={[]}
        docPreview={{
          documentId: 'd1',
          title: 'Empty Draft',
          mimeType: 'application/vnd.google-apps.document',
          modifiedTime: null,
          webViewLink: 'https://docs.google.com/document/d/d1/edit',
          contentText: '',
          charCount: 0,
        }}
        busyId={null}
        onPreviewDoc={onPreviewDoc}
        onImportDoc={onImportDoc}
      />,
    );
    expect(screen.getByTestId('gws-doc-preview')).toHaveTextContent(
      'This Google Doc contains no text.',
    );
    expect(screen.getByText('No Google Docs found in your Google Drive.')).toBeInTheDocument();

    rerender(
      <GoogleDocsTab
        loading={false}
        docs={[{ id: 'd1', name: 'Board Narrative', modifiedTime: '2026-12-08T12:00:00Z' }]}
        docPreview={null}
        busyId={null}
        onPreviewDoc={onPreviewDoc}
        onImportDoc={onImportDoc}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Doc' }));
    expect(onPreviewDoc).toHaveBeenCalledWith('d1');
    expect(onImportDoc).toHaveBeenCalledWith('d1');
  });

  it('renders Google Sheets preview sample cap with hidden row count and row actions', () => {
    const onPreviewSheet = vi.fn();
    const onSaveSheetToFiles = vi.fn();
    const onImportCanonicalRows = vi.fn();
    const sheetData = {
      title: 'Gift Register',
      sheetName: 'FY26',
      headers: ['Donor'],
      rows: [
        { Donor: 'A' },
        { Donor: 'B' },
        { Donor: 'C' },
        { Donor: 'D' },
        { Donor: 'E' },
        { Donor: 'F' },
      ],
      totalRows: 6,
    };

    const { rerender } = render(
      <GoogleSheetsTab
        loading={false}
        sheets={[{ id: 's1', name: 'Gift Register' }]}
        sheetPreview={{ spreadsheetId: 's1', data: sheetData }}
        busyId={null}
        onPreviewSheet={onPreviewSheet}
        onSaveSheetToFiles={onSaveSheetToFiles}
        onImportCanonicalRows={onImportCanonicalRows}
      />,
    );

    expect(screen.getByTestId('gws-sheet-preview-overflow')).toHaveTextContent(
      'Showing 5 of 6 rows (1 more rows included when saving or importing).',
    );
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Sheet to Files' }));
    fireEvent.click(screen.getByRole('button', { name: /Import Rows to Canonical Record/i }));
    expect(onPreviewSheet).toHaveBeenCalledWith('s1');
    expect(onSaveSheetToFiles).toHaveBeenCalledWith('s1');
    expect(onImportCanonicalRows).toHaveBeenCalledWith('s1', sheetData);

    rerender(
      <GoogleSheetsTab
        loading={false}
        sheets={[]}
        sheetPreview={{
          spreadsheetId: 's2',
          data: { title: 'Blank', sheetName: 'Tab1', headers: [], rows: [], totalRows: 0 },
        }}
        busyId={null}
        onPreviewSheet={onPreviewSheet}
        onSaveSheetToFiles={onSaveSheetToFiles}
        onImportCanonicalRows={onImportCanonicalRows}
      />,
    );
    expect(screen.getByText('No columns found in this sheet.')).toBeInTheDocument();
    expect(screen.getByText('No Google Sheets found in your Google Drive.')).toBeInTheDocument();
  });
});
