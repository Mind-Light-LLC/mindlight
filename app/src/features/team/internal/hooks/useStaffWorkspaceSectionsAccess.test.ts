import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssignableDashboardTabMeta } from '@lib/workspaceDashboardAllowlist';
import type { OrgMapMember } from '../components/orgMap/orgMapTypes';
import { useStaffWorkspaceSectionsAccess } from './useStaffWorkspaceSectionsAccess';

const updateMemberMock = vi.hoisted(() => vi.fn());
const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    teamApi: {
      updateMember: updateMemberMock,
    },
  };
});
vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

const ASSIGNABLE: AssignableDashboardTabMeta[] = [
  { id: 'grants', label: 'Grants' } as AssignableDashboardTabMeta,
  { id: 'donors', label: 'Donors' } as AssignableDashboardTabMeta,
];

function buildMember(overrides: Partial<OrgMapMember> = {}): OrgMapMember {
  return {
    id: 'member-1',
    role: 'staff',
    dashboard_allowed_tabs: ['grants'],
    ...overrides,
  } as OrgMapMember;
}

describe('useStaffWorkspaceSectionsAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hydrates custom allowed tabs, toggles selection, and saves via teamApi', async () => {
    updateMemberMock.mockResolvedValue({ data: {}, error: null });
    const onPersistSuccess = vi.fn();
    const member = buildMember();

    const { result } = renderHook(() =>
      useStaffWorkspaceSectionsAccess({
        member,
        assignable: ASSIGNABLE,
        persistEnabled: true,
        onPersistSuccess,
      }),
    );

    expect(result.current.mode).toBe('custom');
    expect([...result.current.picked]).toEqual(['grants']);

    act(() => {
      result.current.toggleTab('donors');
    });
    expect([...result.current.picked]).toEqual(['grants', 'donors']);

    await act(async () => {
      await result.current.handleSaveAccess();
    });

    expect(updateMemberMock).toHaveBeenCalledWith('member-1', {
      dashboard_allowed_tabs: ['grants', 'donors'],
    });
    expect(toastMocks.success).toHaveBeenCalledWith('Workspace access updated.');
    expect(onPersistSuccess).toHaveBeenCalledTimes(1);
  });

  it('surfaces save errors through toast.error', async () => {
    updateMemberMock.mockResolvedValue({ data: null, error: new Error('Permission denied') });
    const member = buildMember({ dashboard_allowed_tabs: null });
    const onPersistSuccess = vi.fn();

    const { result } = renderHook(() =>
      useStaffWorkspaceSectionsAccess({
        member,
        assignable: ASSIGNABLE,
        persistEnabled: true,
        onPersistSuccess,
      }),
    );

    expect(result.current.mode).toBe('full');

    await act(async () => {
      await result.current.handleSaveAccess();
    });

    expect(toastMocks.error).toHaveBeenCalledWith('Permission denied');
  });
});
