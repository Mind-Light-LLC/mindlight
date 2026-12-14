import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const saveMemoryDocument = vi.fn();
const compileMemoryDocumentFromEntries = vi.fn();

vi.mock('@api', () => ({
  intelligenceApi: {
    saveMemoryDocument: (...args: unknown[]) => saveMemoryDocument(...args),
    compileMemoryDocumentFromEntries: (...args: unknown[]) =>
      compileMemoryDocumentFromEntries(...args),
  },
}));

import { AboutNarrativeCard } from './AboutNarrativeCard';

const documentRow = {
  id: 'doc-1',
  title: 'What Mind Light knows about us',
  content: 'We are a verified-first nonprofit.',
  entity_version: 7,
};

function renderCard({
  canManage = true,
  document = documentRow,
  onReload = vi.fn().mockResolvedValue(undefined),
} = {}) {
  render(
    <AboutNarrativeCard
      nonprofitId="org-1"
      canManage={canManage}
      document={document}
      loading={false}
      onReload={onReload}
    />,
  );
  return { onReload };
}

describe('AboutNarrativeCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveMemoryDocument.mockResolvedValue({ data: documentRow, error: null });
    compileMemoryDocumentFromEntries.mockResolvedValue({ data: documentRow, error: null });
  });

  it('renders the narrative read-only for non-managers', () => {
    renderCard({ canManage: false });
    expect(screen.getByText('We are a verified-first nonprofit.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Recompile/ })).toBeNull();
  });

  it('saves an edited narrative with the expected entity version', async () => {
    const { onReload } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Edit the About narrative'), {
      target: { value: 'Updated narrative.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(saveMemoryDocument).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofit_id: 'org-1',
          content: 'Updated narrative.',
          expectedEntityVersion: 7,
        }),
      ),
    );
    await waitFor(() => expect(onReload).toHaveBeenCalled());
  });

  it('recompiles from entries', async () => {
    const { onReload } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: /Recompile from entries/ }));
    await waitFor(() => expect(compileMemoryDocumentFromEntries).toHaveBeenCalledWith('org-1'));
    await waitFor(() => expect(onReload).toHaveBeenCalled());
  });

  it('surfaces an entity-version conflict with a reload path, never silently overwriting', async () => {
    saveMemoryDocument.mockResolvedValue({
      data: null,
      error: new Error('Stale entity version: the document changed since you loaded it.'),
    });
    const { onReload } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Stale entity version/);
    fireEvent.click(screen.getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => expect(onReload).toHaveBeenCalled());
  });

  it('surfaces the quota error message verbatim', async () => {
    saveMemoryDocument.mockResolvedValue({
      data: null,
      error: new Error('Memory quota exceeded for this workspace.'),
    });
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Memory quota exceeded for this workspace.',
    );
  });

  it('shows an honest empty state when no narrative exists', () => {
    renderCard({ document: null });
    expect(screen.getByText(/No narrative yet\./)).toBeInTheDocument();
  });
});
