import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConnectedDuplicateMergeQueue,
  buildDuplicateCandidates,
} from './ConnectedDuplicateMergeQueue';

const apiMocks = vi.hoisted(() => ({
  listCrmMergeAudit: vi.fn(),
  approveDuplicateMerge: vi.fn(),
  reverseDuplicateMerge: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmMergeAudit: apiMocks.listCrmMergeAudit,
  approveDuplicateMerge: apiMocks.approveDuplicateMerge,
  reverseDuplicateMerge: apiMocks.reverseDuplicateMerge,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ user: { id: 'staff-1' }, nonprofit: { id: 'np-1' } }),
}));

describe('ConnectedDuplicateMergeQueue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.listCrmMergeAudit.mockResolvedValue({ data: [], error: null });
  });

  it('derives duplicate candidates strictly scoped to crm_contacts and excludes merged ids', () => {
    const candidates = buildDuplicateCandidates(
      [
        { id: 'c-1', name: 'Elena Torres', email: 'elena@example.org', giftCount: 2 },
        { id: 'c-2', name: 'Elena Torres', email: 'elena@example.org', giftCount: 1 },
        { id: 'c-3', name: 'Merged Person', email: 'elena@example.org', giftCount: 1 },
      ],
      new Set(['c-3']),
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0].survivor.recordSource).toBe('crm_contacts');
    expect(candidates[0].duplicate.recordSource).toBe('crm_contacts');
    expect(candidates[0].matchReasons).toEqual(['Same email address', 'Matching donor name']);
  });

  it('loads merge audit history and renders derived duplicate candidates', async () => {
    render(
      <ConnectedDuplicateMergeQueue
        nonprofitId="np-1"
        donors={[
          { id: 'c-1', name: 'Samira Patel', email: 'samira@example.org' },
          { id: 'c-2', name: 'Samira Patel', email: 'samira@example.org' },
        ]}
      />,
    );

    await waitFor(() => {
      expect(apiMocks.listCrmMergeAudit).toHaveBeenCalledWith('np-1');
    });
    expect(await screen.findByText('Samira Patel + Samira Patel')).toBeInTheDocument();
  });
});
