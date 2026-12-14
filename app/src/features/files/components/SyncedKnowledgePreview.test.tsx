import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { LibraryItem } from '@api';
import { SyncedKnowledgePreview } from './SyncedKnowledgePreview';

const mocks = vi.hoisted(() => ({
  readSyncedWorkspaceFileContent: vi.fn(),
}));

vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    readSyncedWorkspaceFileContent: mocks.readSyncedWorkspaceFileContent,
  },
}));

const sampleItem: LibraryItem = {
  id: 'workspace_file:wf-101',
  title: 'Grant Award Email',
  category: 'document',
  mimeType: 'message/rfc822',
  url: 'https://mail.google.com/mail/u/0/#inbox/m-101',
  createdAt: '2026-12-09T00:00:00Z',
};

describe('SyncedKnowledgePreview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows an error alert when nonprofitId is absent', async () => {
    render(<SyncedKnowledgePreview item={sampleItem} fileUrl={sampleItem.url ?? ''} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Workspace context is required to load synced content.',
    );
  });

  it('loads and renders synced Gmail content with external link', async () => {
    mocks.readSyncedWorkspaceFileContent.mockResolvedValueOnce({
      id: 'wf-101',
      title: 'Grant Award Email',
      mimeType: 'message/rfc822',
      externalUrl: 'https://mail.google.com/mail/u/0/#inbox/m-101',
      contentText:
        'Subject: Award Notice\nFrom: board@funder.org\n\nCongratulations on your grant.',
      updatedAt: '2026-12-09T00:00:00Z',
    });

    render(
      <SyncedKnowledgePreview
        item={sampleItem}
        fileUrl="https://mail.google.com/mail/u/0/#inbox/m-101"
        nonprofitId="np-1"
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Loading synced Google content...');
    expect(await screen.findByTestId('synced-knowledge-preview')).toHaveTextContent(
      'Synced Gmail Update',
    );
    expect(screen.getByTestId('synced-gmail-header')).toHaveTextContent('Subject: Award Notice');
    expect(screen.getByTestId('synced-gmail-body')).toHaveTextContent(
      'Congratulations on your grant.',
    );
    expect(mocks.readSyncedWorkspaceFileContent).toHaveBeenCalledWith('np-1', 'wf-101');
  });

  it('renders an alert with fallback Open in Google link when read fails', async () => {
    mocks.readSyncedWorkspaceFileContent.mockRejectedValueOnce(new Error('Permission denied'));

    render(
      <SyncedKnowledgePreview
        item={{ ...sampleItem, mimeType: 'application/vnd.google-apps.document' }}
        fileUrl="https://docs.google.com/document/d/doc-1/edit"
        nonprofitId="np-1"
      />,
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Permission denied');
    expect(screen.getByRole('link', { name: /Open in Google/i })).toHaveAttribute(
      'href',
      'https://docs.google.com/document/d/doc-1/edit',
    );
  });
});
