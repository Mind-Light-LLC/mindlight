import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const exportMemoryBundle = vi.fn();
const teamList = vi.fn();
const getUser = vi.fn();
const triggerDownload = vi.fn();

vi.mock('@api', () => ({
  memoryExportApi: {
    exportMemoryBundle: (...args: unknown[]) => exportMemoryBundle(...args),
  },
  teamApi: { list: (...args: unknown[]) => teamList(...args) },
}));

vi.mock('@api/client', () => ({
  default: { supabase: { auth: { getUser: () => getUser() } } },
}));

vi.mock('@lib/export/pdfHelpers', () => ({
  triggerDownload: (...args: unknown[]) => triggerDownload(...args),
}));

import { normalizeHubTab, useKnowledgeHubController } from './useKnowledgeHubController';

describe('normalizeHubTab', () => {
  it('maps queue and activity onto the audit tab, files onto documents, and defaults to knowledge', () => {
    expect(normalizeHubTab(undefined)).toBe('knowledge');
    expect(normalizeHubTab('everything')).toBe('everything');
    expect(normalizeHubTab('knowledge')).toBe('knowledge');
    expect(normalizeHubTab('memories')).toBe('memories');
    expect(normalizeHubTab('documents')).toBe('documents');
    expect(normalizeHubTab('files')).toBe('documents');
    expect(normalizeHubTab('audit')).toBe('audit');
    expect(normalizeHubTab('queue')).toBe('audit');
    expect(normalizeHubTab('activity')).toBe('audit');
  });
});

describe('useKnowledgeHubController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    teamList.mockResolvedValue({ data: [], error: null });
    exportMemoryBundle.mockResolvedValue({ data: { '@context': 'test' }, error: null });
  });

  it.each([
    ['owner', true],
    ['admin', true],
    ['executive_director', true],
    ['staff', false],
    ['viewer', false],
  ])('canManage for role %s is %s', async (role, expected) => {
    const { result } = renderHook(() =>
      useKnowledgeHubController({
        isOpen: true,
        nonprofitId: 'org-1',
        team: [{ profile_id: 'user-1', role }],
      }),
    );
    await waitFor(() => expect(result.current.currentUserId).toBe('user-1'));
    expect(result.current.canManage).toBe(expected);
  });

  it('self-loads membership only when the host passes no team', async () => {
    teamList.mockResolvedValue({
      data: [{ profile_id: 'user-1', role: 'owner' }],
      error: null,
    });
    const { result } = renderHook(() =>
      useKnowledgeHubController({ isOpen: true, nonprofitId: 'org-1' }),
    );
    await waitFor(() => expect(result.current.canManage).toBe(true));
    expect(teamList).toHaveBeenCalledWith('org-1');
  });

  it('does not self-load when the host passes a team', async () => {
    const { result } = renderHook(() =>
      useKnowledgeHubController({
        isOpen: true,
        nonprofitId: 'org-1',
        team: [{ profile_id: 'user-1', role: 'staff' }],
      }),
    );
    await waitFor(() => expect(result.current.currentUserId).toBe('user-1'));
    expect(teamList).not.toHaveBeenCalled();
  });

  it('normalizes the initial tab and exposes the pending filter for queue', async () => {
    const { result } = renderHook(() =>
      useKnowledgeHubController({ isOpen: true, nonprofitId: 'org-1', initialTab: 'queue' }),
    );
    expect(result.current.activeTab).toBe('audit');
    expect(result.current.auditInitialFilter).toBe('pending');
  });

  it('toggles workspace filter on and off', () => {
    const { result } = renderHook(() =>
      useKnowledgeHubController({ isOpen: true, nonprofitId: 'org-1' }),
    );
    expect(result.current.workspaceFilter).toBeNull();
    act(() => {
      result.current.toggleWorkspaceFilter('grants');
    });
    expect(result.current.workspaceFilter).toBe('grants');
    act(() => {
      result.current.toggleWorkspaceFilter('grants');
    });
    expect(result.current.workspaceFilter).toBeNull();
  });

  it('exports the JSON-LD bundle through the download helper', async () => {
    const { result } = renderHook(() =>
      useKnowledgeHubController({ isOpen: true, nonprofitId: 'org-1' }),
    );
    await act(async () => {
      await result.current.handleExportBundle();
    });
    expect(exportMemoryBundle).toHaveBeenCalledWith({ nonprofitId: 'org-1', scope: 'full' });
    expect(triggerDownload).toHaveBeenCalledWith(
      expect.any(String),
      'phil-memory-org-1.jsonld',
      'application/ld+json',
    );
    expect(result.current.exporting).toBe(false);
  });

  it('leaves the UI stable when the export fails', async () => {
    exportMemoryBundle.mockResolvedValue({ data: null, error: new Error('nope') });
    const { result } = renderHook(() =>
      useKnowledgeHubController({ isOpen: true, nonprofitId: 'org-1' }),
    );
    await act(async () => {
      await result.current.handleExportBundle();
    });
    expect(triggerDownload).not.toHaveBeenCalled();
    expect(result.current.exporting).toBe(false);
  });
});
