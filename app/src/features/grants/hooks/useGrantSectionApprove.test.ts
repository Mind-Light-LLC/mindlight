/**
 * useGrantSectionApprove: unit tests.
 * Covers: approve + capture both succeed; approve succeeds while capture fails
 * (the approve result is still returned and nothing throws); failed or zero-row
 * approve surfaces an error and never fires capture.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@api', () => ({
  grantsApi: {
    approveSectionDraft: vi.fn(),
  },
  grantKbApi: {
    captureApprovedSection: vi.fn(),
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: { id: 'user-1' } })),
}));

import { useGrantSectionApprove } from './useGrantSectionApprove';
import { grantsApi, grantKbApi } from '@api';

const mockGrantsApi = grantsApi as unknown as {
  approveSectionDraft: ReturnType<typeof vi.fn>;
};
const mockKbApi = grantKbApi as unknown as {
  captureApprovedSection: ReturnType<typeof vi.fn>;
};

describe('useGrantSectionApprove', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('approves the section and fires capture (both succeed)', async () => {
    mockGrantsApi.approveSectionDraft.mockResolvedValue({ data: { id: 'sec-1' }, error: null });
    mockKbApi.captureApprovedSection.mockResolvedValue({ data: { ok: true }, error: null });

    const { result } = renderHook(() => useGrantSectionApprove());
    const res = await result.current.approveSection('sec-1');

    expect(mockGrantsApi.approveSectionDraft).toHaveBeenCalledWith('sec-1', 'user-1');
    expect(res.error).toBeNull();
    expect(res.data).toEqual({ id: 'sec-1' });
    await waitFor(() =>
      expect(mockKbApi.captureApprovedSection).toHaveBeenCalledWith({ sectionId: 'sec-1' }),
    );
  });

  it('still returns the approve result when capture rejects (no throw)', async () => {
    mockGrantsApi.approveSectionDraft.mockResolvedValue({ data: { id: 'sec-2' }, error: null });
    mockKbApi.captureApprovedSection.mockRejectedValue(new Error('capture down'));

    const { result } = renderHook(() => useGrantSectionApprove());

    // Must resolve (not reject) even though capture throws.
    const res = await result.current.approveSection('sec-2');
    expect(res.error).toBeNull();
    expect(res.data).toEqual({ id: 'sec-2' });
    await waitFor(() => expect(mockKbApi.captureApprovedSection).toHaveBeenCalled());
  });

  it('does not fire capture when the approve itself failed', async () => {
    mockGrantsApi.approveSectionDraft.mockResolvedValue({
      data: null,
      error: new Error('rls denied'),
    });

    const { result } = renderHook(() => useGrantSectionApprove());
    const res = await result.current.approveSection('sec-3');

    expect(res.error).toBeInstanceOf(Error);
    expect(mockKbApi.captureApprovedSection).not.toHaveBeenCalled();
  });

  it('treats a zero-row update (data: null, error: null) as an error and does not fire capture', async () => {
    mockGrantsApi.approveSectionDraft.mockResolvedValue({
      data: null,
      error: null,
    });

    const { result } = renderHook(() => useGrantSectionApprove());
    const res = await result.current.approveSection('sec-4');

    expect(res.data).toBeNull();
    expect(res.error).toBeInstanceOf(Error);
    expect((res.error as Error).message).toBe('Section approval affected no rows');
    expect(mockKbApi.captureApprovedSection).not.toHaveBeenCalled();
  });
});
