import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { toAwardedGrantRecord, useExportAwardState } from './useExportAwardState';

const { mockList, mockGetById } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockGetById: vi.fn(),
}));

vi.mock('@api', () => ({
  grantsApi: {
    list: (orgId: string) => mockList(orgId),
    getById: (id: string) => mockGetById(id),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockList.mockResolvedValue({ data: [], error: null });
  mockGetById.mockResolvedValue({ data: null, error: null });
});

describe('useExportAwardState', () => {
  it('extracts GrantRecordLike only for awarded or reporting rows', () => {
    expect(toAwardedGrantRecord({ id: 'app-1', status: 'submitted' })).toBeNull();
    expect(
      toAwardedGrantRecord({
        id: 'app-1',
        nonprofit_id: 'org-1',
        status: 'awarded',
        title: 'Youth Arts',
        amount_requested: 50000,
      }),
    ).toMatchObject({ id: 'app-1', title: 'Youth Arts', amount_requested: 50000 });
  });

  it('loads awarded application record via getById when grant prop was omitted', async () => {
    mockGetById.mockResolvedValue({
      data: {
        id: 'app-1',
        nonprofit_id: 'org-1',
        status: 'awarded',
        title: 'Irvine Arts Award',
      },
      error: null,
    });

    const { result } = renderHook(() =>
      useExportAwardState({
        applicationId: 'app-1',
        nonprofitId: 'org-1',
        title: 'Irvine Arts Award',
      }),
    );

    await waitFor(() => expect(result.current.effectiveGrant?.title).toBe('Irvine Arts Award'));
    expect(result.current.effectiveGrantId).toBe('app-1');
  });
});
