import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

const suggestWebsiteImportSite = vi.fn();
const queueWebsiteImportProgramDrafts = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    intelligenceApi: {
      ...((actual.intelligenceApi ?? {}) as Record<string, unknown>),
      suggestWebsiteImportSite: (...args: unknown[]) => suggestWebsiteImportSite(...args),
      queueWebsiteImportProgramDrafts: (...args: unknown[]) =>
        queueWebsiteImportProgramDrafts(...args),
    },
  };
});

import { WebsiteImportCard } from './WebsiteImportCard';
import { describeWebsiteImportResult } from './useWebsiteImportRun';

const PROFILE_SITE = {
  suggestion: { suggestedUrl: 'https://example.org', source: 'profile' as const, confidence: 1 },
  error: null,
};

describe('describeWebsiteImportResult', () => {
  const base = {
    orchestrationRunId: 'run-1',
    siteUrl: 'https://example.org',
    programsSeen: 3,
    workItemIds: [] as string[],
    workItemCount: 0,
    previouslyImportedAt: null as string | null,
  };

  it('counts the drafts staged and says nothing is saved yet', () => {
    const text = describeWebsiteImportResult({
      ...base,
      workItemIds: ['a', 'b'],
      workItemCount: 2,
    });
    expect(text).toContain('Staged 2 program drafts');
    expect(text).toContain('Nothing is saved until you approve it.');
  });

  it('uses the singular for one draft', () => {
    expect(
      describeWebsiteImportResult({ ...base, workItemIds: ['a'], workItemCount: 1 }),
    ).toContain('Staged 1 program draft ');
  });

  it('explains a repeat import instead of claiming an empty site', () => {
    const text = describeWebsiteImportResult({
      ...base,
      previouslyImportedAt: '2026-08-15T10:00:00.000Z',
    });
    expect(text).toContain('already imported recently');
    expect(text).not.toContain('did not find programs');
  });

  it('is honest when a scan staged nothing at all', () => {
    const text = describeWebsiteImportResult({ ...base, programsSeen: 0 });
    expect(text).toContain('did not find programs to draft');
    expect(text).toContain('Nothing was saved.');
  });
});

describe('WebsiteImportCard', () => {
  beforeEach(() => {
    suggestWebsiteImportSite.mockResolvedValue(PROFILE_SITE);
    queueWebsiteImportProgramDrafts.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('seeds the URL field from the detected site', async () => {
    render(<WebsiteImportCard nonprofitId="np-1" />);
    await waitFor(() =>
      expect(screen.getByLabelText('Website to read')).toHaveValue('https://example.org'),
    );
    expect(suggestWebsiteImportSite).toHaveBeenCalledWith('np-1');
  });

  it('runs the GOVERNED queue action, never a chat handoff', async () => {
    const user = userEvent.setup();
    queueWebsiteImportProgramDrafts.mockResolvedValue({
      ok: true,
      error: null,
      queued: {
        orchestrationRunId: 'run-1',
        siteUrl: 'https://example.org',
        programsSeen: 4,
        workItemIds: ['wi-1', 'wi-2'],
        workItemCount: 2,
        previouslyImportedAt: null,
      },
    });
    const openPhil = vi.fn();
    window.addEventListener('open-phil', openPhil);
    try {
      render(<WebsiteImportCard nonprofitId="np-1" />);
      await waitFor(() =>
        expect(screen.getByLabelText('Website to read')).toHaveValue('https://example.org'),
      );
      await user.click(screen.getByRole('button', { name: /Run website import/ }));
      await screen.findByRole('status');
    } finally {
      window.removeEventListener('open-phil', openPhil);
    }
    expect(queueWebsiteImportProgramDrafts).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org',
    });
    // The dead keyword path: this card must not fabricate a Phil turn.
    expect(openPhil).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Staged 2 program drafts');
    expect(screen.getByRole('status')).toHaveTextContent('Needs you');
  });

  it('lets an admin type a site when none is on file', async () => {
    const user = userEvent.setup();
    suggestWebsiteImportSite.mockResolvedValue({
      suggestion: { suggestedUrl: null, source: 'none', confidence: 0 },
      error: null,
    });
    queueWebsiteImportProgramDrafts.mockResolvedValue({
      ok: true,
      error: null,
      queued: {
        orchestrationRunId: 'run-2',
        siteUrl: 'https://typed.org/',
        programsSeen: 1,
        workItemIds: ['wi-9'],
        workItemCount: 1,
        previouslyImportedAt: null,
      },
    });
    render(<WebsiteImportCard nonprofitId="np-1" />);
    const field = screen.getByLabelText('Website to read');
    await waitFor(() => expect(field).not.toBeDisabled());
    expect(screen.getByRole('button', { name: /Run website import/ })).toBeDisabled();
    await user.type(field, 'typed.org');
    await user.click(screen.getByRole('button', { name: /Run website import/ }));
    await waitFor(() =>
      expect(queueWebsiteImportProgramDrafts).toHaveBeenCalledWith({
        nonprofitId: 'np-1',
        siteUrl: 'typed.org',
      }),
    );
  });

  it('shows the failure rather than a success it cannot prove', async () => {
    const user = userEvent.setup();
    queueWebsiteImportProgramDrafts.mockResolvedValue({
      ok: false,
      queued: null,
      error: 'Forbidden',
    });
    render(<WebsiteImportCard nonprofitId="np-1" />);
    await waitFor(() =>
      expect(screen.getByLabelText('Website to read')).toHaveValue('https://example.org'),
    );
    await user.click(screen.getByRole('button', { name: /Run website import/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('flags an inferred site so nobody scans a stranger by accident', async () => {
    suggestWebsiteImportSite.mockResolvedValue({
      suggestion: { suggestedUrl: 'https://guess.org', source: 'inferred', confidence: 0.4 },
      error: null,
    });
    render(<WebsiteImportCard nonprofitId="np-1" />);
    expect(await screen.findByText(/guessed this address/)).toBeInTheDocument();
  });
});
