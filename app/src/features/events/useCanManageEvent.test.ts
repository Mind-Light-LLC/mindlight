import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { api } from '@api';
import { useCanManageEvent } from './useCanManageEvent';

interface ViewerState {
  user: { id: string } | null;
  profile: { nonprofit_id: string | null } | null;
}

const viewer: ViewerState = { user: null, profile: null };

vi.mock('@api', () => ({
  api: { list: vi.fn() },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: viewer.user }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: viewer.profile }),
}));

const listMock = vi.mocked(api.list);
const EVENT = { nonprofit_id: 'org-1' };

function adminRows(rows: Array<{ id: string }>) {
  listMock.mockResolvedValue({ data: rows, error: null, count: null, hasMore: false });
}

describe('useCanManageEvent', () => {
  beforeEach(() => {
    listMock.mockReset();
    viewer.user = null;
    viewer.profile = null;
  });

  it('is true for a member whose profile is linked to the event org', () => {
    viewer.user = { id: 'user-1' };
    viewer.profile = { nonprofit_id: 'org-1' };
    adminRows([]);

    const { result } = renderHook(() => useCanManageEvent(EVENT));

    expect(result.current).toBe(true);
    expect(listMock).not.toHaveBeenCalled();
  });

  it('is true for an active admin whose profile is not linked to the org', async () => {
    viewer.user = { id: 'owner-1' };
    viewer.profile = { nonprofit_id: null };
    adminRows([{ id: 'admin-row-1' }]);

    const { result } = renderHook(() => useCanManageEvent(EVENT));

    await waitFor(() => expect(result.current).toBe(true));
    expect(listMock).toHaveBeenCalledWith(
      'nonprofit_admins',
      { user_id: 'owner-1', nonprofit_id: 'org-1', status: 'active' },
      { select: 'id', limit: 1 },
    );
  });

  it('is false for a signed-in user with no link and no admin row', async () => {
    viewer.user = { id: 'stranger-1' };
    viewer.profile = { nonprofit_id: 'org-2' };
    adminRows([]);

    const { result } = renderHook(() => useCanManageEvent(EVENT));

    await waitFor(() => expect(listMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('is false for a signed-out viewer and never queries', () => {
    adminRows([{ id: 'admin-row-1' }]);

    const { result } = renderHook(() => useCanManageEvent(EVENT));

    expect(result.current).toBe(false);
    expect(listMock).not.toHaveBeenCalled();
  });
});
