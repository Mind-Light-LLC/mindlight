import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { LibraryItem } from '@api';
import { zIndex } from '@styles/tokens';
import { Modal } from '@components/ui/Modal';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { FilePreviewModal } from './FilePreviewModal';

const readSyncedMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    readSyncedWorkspaceFileContent: readSyncedMock,
  },
}));

/** The document preview on the Modal contract (D1.1a). */

beforeEach(() => {
  resetOverlayRuntime();
  readSyncedMock.mockReset();
});
afterEach(() => resetOverlayRuntime());

const item: LibraryItem = {
  id: 'workspace_file:1',
  kind: 'workspace_file',
  title: 'Impact report.pdf',
  discipline: null,
  folder: null,
  folderLabel: null,
  createdAt: '2026-06-18T00:00:00Z',
  url: 'https://example.com/report.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 20480,
  previewable: true,
};

function renderPreview(overrides: Partial<React.ComponentProps<typeof FilePreviewModal>> = {}) {
  const onClose = vi.fn();
  const utils = render(
    <FilePreviewModal item={item} onClose={onClose} onDownload={vi.fn()} {...overrides} />,
  );
  return { ...utils, onClose };
}

describe('FilePreviewModal contract', () => {
  it('renders nothing without an item to show', () => {
    renderPreview({ item: null });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never frames or links a stored script or dangerous scheme URL', () => {
    // workspace_files.public_url is written by the teammate who uploaded the file, and
    // a javascript: or data: URL in an iframe src runs on load, with no click at all.
    for (const unsafeUrl of [
      'javascript:alert(document.cookie)',
      '  JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'blob:https://mindlight.studio/550e8400-e29b-41d4-a716-446655440000',
    ]) {
      const { unmount } = renderPreview({ item: { ...item, url: unsafeUrl } });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.querySelector('iframe, a')).toBeNull();
      unmount();
    }
  });

  it('frames and links a real file URL with noopener noreferrer', () => {
    renderPreview();
    const open = screen.getByRole('link', { name: 'Open in new tab' });
    expect(open).toHaveAttribute('href', item.url);
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    const frame = document.querySelector('iframe');
    expect(frame).toHaveAttribute('src', item.url);
    expect(frame).not.toHaveAttribute('sandbox');
  });

  it('applies restrictive empty sandbox on fallback iframe when mimeType is unknown or non-PDF', () => {
    const { unmount } = renderPreview({
      item: { ...item, mimeType: null, title: 'untyped-document.pdf' },
    });
    const untypedPdfFrame = document.querySelector('iframe');
    expect(untypedPdfFrame).not.toBeNull();
    expect(untypedPdfFrame?.getAttribute('sandbox')).toBe('');
    unmount();

    renderPreview({
      item: {
        ...item,
        mimeType: 'application/x-pdf',
        title: 'nonstandard.pdf',
      },
    });
    const nonStandardFrame = document.querySelector('iframe');
    expect(nonStandardFrame).not.toBeNull();
    expect(nonStandardFrame?.getAttribute('sandbox')).toBe('');
  });

  it('is a labelled modal frame portalled to the body on the workspaceDialog rung', () => {
    const { container } = renderPreview();
    const dialog = screen.getByRole('dialog', { name: 'Preview Impact report.pdf' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    const backdrop = dialog.parentElement as HTMLElement;
    expect(backdrop.parentElement).toBe(document.body);
    expect(Number(backdrop.style.zIndex)).toBe(zIndex.workspaceDialog);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderPreview();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a backdrop click but not on a click inside the frame', () => {
    const { onClose } = renderPreview();
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the frame', () => {
    renderPreview();
    const download = screen.getByRole('button', { name: 'Download' });
    const close = screen.getByRole('button', { name: 'Close preview' });
    close.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(download).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(close).toHaveFocus();
  });

  it('owns Escape over the Files window it is raised from, leaving the window open', async () => {
    const onCloseWindow = vi.fn();
    const onClosePreview = vi.fn();
    render(
      <Modal isOpen onClose={onCloseWindow} aria-label="Files">
        <Modal.Body>
          <FilePreviewModal item={item} onClose={onClosePreview} onDownload={vi.fn()} />
        </Modal.Body>
      </Modal>,
    );
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(onClosePreview).toHaveBeenCalledTimes(1);
    expect(onCloseWindow).not.toHaveBeenCalled();
  });

  it('renders the formatted created date in the footer meta, in the viewer local zone', () => {
    renderPreview();
    const expected = new Date(item.createdAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(screen.getByRole('dialog', { name: 'Preview Impact report.pdf' }).textContent).toContain(
      expected,
    );
  });

  it('displays synced Gmail message header card and body via SyncedKnowledgePreview', async () => {
    readSyncedMock.mockResolvedValueOnce({
      ok: true,
      workspaceFileId: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Grant Award Letter',
      mimeType: 'message/rfc822',
      sourceSystem: 'google_workspace',
      storagePath: 'gmail://msg-1',
      publicUrl: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
      updatedAt: '2026-12-08T00:00:00Z',
      contentText:
        'Subject: Grant Award Letter\nFrom: grants@foundation.org\nDate: Dec 8, 2026\nAttachments: AwardTerms.pdf\n\nWe are pleased to award $25,000.',
      chunkCount: 1,
    });

    renderPreview({
      nonprofitId: 'np-1',
      item: {
        ...item,
        id: 'workspace_file-550e8400-e29b-41d4-a716-446655440000',
        title: 'Grant Award Letter',
        url: 'https://mail.google.com/mail/u/0/#inbox/msg-1',
        mimeType: 'message/rfc822',
      },
    });

    const header = await screen.findByTestId('synced-gmail-header');
    expect(readSyncedMock).toHaveBeenCalledWith('np-1', '550e8400-e29b-41d4-a716-446655440000');
    expect(header).toHaveTextContent('Subject: Grant Award Letter');
    expect(header).toHaveTextContent('grants@foundation.org');
    expect(header).toHaveTextContent('AwardTerms.pdf');
    expect(screen.getByTestId('synced-gmail-body')).toHaveTextContent(
      'We are pleased to award $25,000.',
    );
  });

  it('parses synced Google Sheets sanitized rows into an HTML table with governance note', async () => {
    readSyncedMock.mockResolvedValueOnce({
      ok: true,
      workspaceFileId: 'sheet-uuid-1',
      title: 'FY26 Budget - Summary',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      sourceSystem: 'google_workspace',
      storagePath: 'gdrive://sheet-1:Summary',
      publicUrl: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
      updatedAt: '2026-12-08T00:00:00Z',
      contentText: [
        'Spreadsheet: FY26 Budget (Tab: Summary)',
        'Total rows: 2',
        'Columns: Program, Budget',
        'Governance note: 1 sensitive PII columns omitted.',
        'Row 1: Program: Youth Arts | Budget: $40,000',
        'Row 2: Program: Food Pantry | Budget: $65,000',
      ].join('\n'),
      chunkCount: 1,
    });

    renderPreview({
      nonprofitId: 'np-1',
      item: {
        ...item,
        id: 'workspace_file:sheet-uuid-1',
        title: 'FY26 Budget - Summary',
        url: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
        mimeType: 'application/vnd.google-apps.spreadsheet',
      },
    });

    expect(await screen.findByTestId('synced-sheet-governance-note')).toHaveTextContent(
      '1 sensitive PII columns omitted',
    );
    const table = screen.getByTestId('synced-sheet-table');
    expect(table).toHaveTextContent('Youth Arts');
    expect(table).toHaveTextContent('$65,000');
  });

  it('displays synced Google Docs paragraphs and falls back cleanly on error', async () => {
    readSyncedMock.mockResolvedValueOnce({
      ok: true,
      workspaceFileId: 'doc-uuid-1',
      title: 'Strategic Plan',
      mimeType: 'application/vnd.google-apps.document',
      sourceSystem: 'google_workspace',
      storagePath: 'gdrive://doc-1',
      publicUrl: 'https://docs.google.com/document/d/doc-1/edit',
      updatedAt: '2026-12-08T00:00:00Z',
      contentText: 'Strategic Plan\n\nExpand California youth literacy cohorts.',
      chunkCount: 1,
    });

    const { unmount } = renderPreview({
      nonprofitId: 'np-1',
      item: {
        ...item,
        id: 'wf:doc-uuid-1',
        title: 'Strategic Plan',
        url: 'https://docs.google.com/document/d/doc-1/edit',
        mimeType: 'application/vnd.google-apps.document',
      },
    });

    expect(await screen.findByTestId('synced-doc-content')).toHaveTextContent(
      'Expand California youth literacy cohorts.',
    );
    expect(screen.getByRole('link', { name: /Open in Google/i })).toHaveAttribute(
      'href',
      'https://docs.google.com/document/d/doc-1/edit',
    );
    unmount();

    readSyncedMock.mockRejectedValueOnce(new Error('Chunks unavailable'));
    renderPreview({
      nonprofitId: 'np-1',
      item: {
        ...item,
        id: 'doc-uuid-2',
        title: 'Broken Doc',
        url: 'https://docs.google.com/document/d/doc-2/edit',
        mimeType: 'application/vnd.google-apps.document',
      },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Chunks unavailable');
  });
});
