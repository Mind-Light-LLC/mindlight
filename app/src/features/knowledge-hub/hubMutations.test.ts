import { describe, expect, it, vi, beforeEach } from 'vitest';

const updateMemoryEntry = vi.fn();
const forgetMemoryEntry = vi.fn();
const createMemoryEntry = vi.fn();
const getWorkItemById = vi.fn();
const logAction = vi.fn();
const executeWorkItem = vi.fn();
const rejectWorkItem = vi.fn();

vi.mock('@api', () => ({
  intelligenceApi: {
    updateMemoryEntry: (...args: unknown[]) => updateMemoryEntry(...args),
    forgetMemoryEntry: (...args: unknown[]) => forgetMemoryEntry(...args),
    createMemoryEntry: (...args: unknown[]) => createMemoryEntry(...args),
    getWorkItemById: (...args: unknown[]) => getWorkItemById(...args),
    logAction: (...args: unknown[]) => logAction(...args),
  },
  assistantActions: {
    executeWorkItem: (...args: unknown[]) => executeWorkItem(...args),
    rejectWorkItem: (...args: unknown[]) => rejectWorkItem(...args),
  },
}));

const dispatchDashboardTabNavigation = vi.fn();

vi.mock('@lib/dashboardNavigation', () => ({
  dispatchDashboardTabNavigation: (...args: unknown[]) => dispatchDashboardTabNavigation(...args),
}));

vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));

import {
  hubApproveWorkItem,
  hubForgetMemory,
  hubRejectWorkItem,
  hubSaveMemoryCorrection,
  hubUpdateMemoryEntry,
} from './hubMutations';

const member = { profile_id: 'user-1', full_name: 'Dishant', role: 'owner' };

describe('hubMutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateMemoryEntry.mockResolvedValue({ data: { id: 'mem-1' }, error: null });
    forgetMemoryEntry.mockResolvedValue({ data: null, error: null });
    createMemoryEntry.mockResolvedValue({ data: { id: 'mem-new' }, error: null });
    getWorkItemById.mockResolvedValue({ data: { id: 'wi-1', draft_action: {} }, error: null });
    logAction.mockResolvedValue({ data: null, error: null });
    executeWorkItem.mockResolvedValue({ success: true, executedActionName: 'noop' });
    rejectWorkItem.mockResolvedValue({ data: null, error: null });
  });

  it('updates a memory entry with its entity version, logs, and reloads', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    await hubUpdateMemoryEntry({
      id: 'mem-1',
      payload: { status: 'approved' },
      entries: [{ id: 'mem-1', entity_version: 3 }],
      nonprofitId: 'org-1',
      currentUserId: 'user-1',
      currentMember: member,
      reload,
    });
    expect(updateMemoryEntry).toHaveBeenCalledWith('mem-1', {
      status: 'approved',
      expectedEntityVersion: 3,
    });
    expect(logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action_name: 'memory-update', nonprofit_id: 'org-1' }),
    );
    expect(reload).toHaveBeenCalled();
  });

  it('does not log on an update error but still reloads (no throw)', async () => {
    updateMemoryEntry.mockResolvedValue({ data: null, error: new Error('version conflict') });
    const reload = vi.fn().mockResolvedValue(undefined);
    await expect(
      hubUpdateMemoryEntry({
        id: 'mem-1',
        payload: {},
        entries: [],
        nonprofitId: 'org-1',
        currentUserId: 'user-1',
        currentMember: member,
        reload,
      }),
    ).resolves.toBeUndefined();
    expect(logAction).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it('forgets a memory entry with its entity version and reloads', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    await hubForgetMemory({ id: 'mem-1', entries: [{ id: 'mem-1', entity_version: 2 }], reload });
    expect(forgetMemoryEntry).toHaveBeenCalledWith('mem-1', { expectedEntityVersion: 2 });
    expect(reload).toHaveBeenCalled();
  });

  it('approves a work item through assistantActions.executeWorkItem and routes program-create to programs:directory', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    executeWorkItem.mockResolvedValueOnce({
      success: true,
      executedActionName: 'program-create',
      data: { program: { id: 'a8b273cd-eef9-4091-a1b2-c3d4e5f6a7b8' } },
    });
    await hubApproveWorkItem({
      workItemId: 'wi-1',
      currentUserId: 'user-1',
      nonprofitId: 'org-1',
      reload,
    });
    expect(executeWorkItem).toHaveBeenCalledWith('wi-1', { userId: 'user-1' });
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'programs:directory',
      'Open Programs',
    );
    expect(reload).toHaveBeenCalled();
  });

  it('rejects a work item and logs the decision', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    await hubRejectWorkItem({
      workItemId: 'wi-1',
      workItems: [{ id: 'wi-1', entity_version: 5 }],
      nonprofitId: 'org-1',
      currentUserId: 'user-1',
      currentMember: member,
      reload,
    });
    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: 5 });
    expect(logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action_name: 'work-item-reject' }),
    );
    expect(reload).toHaveBeenCalled();
  });

  it('does not log a false success when the work item could not be rejected, but still reloads (no throw)', async () => {
    rejectWorkItem.mockResolvedValue({
      data: null,
      error: new Error('This record changed since you loaded it. Refresh and try again.'),
    });
    const reload = vi.fn().mockResolvedValue(undefined);
    await expect(
      hubRejectWorkItem({
        workItemId: 'wi-1',
        workItems: [{ id: 'wi-1', entity_version: 5 }],
        nonprofitId: 'org-1',
        currentUserId: 'user-1',
        currentMember: member,
        reload,
      }),
    ).resolves.toBeUndefined();
    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: 5 });
    // The audit feed must NOT record `result: { success: true }` for a failed rejection.
    expect(logAction).not.toHaveBeenCalled();
    // A reload still runs so the UI reflects the server's truthful state.
    expect(reload).toHaveBeenCalled();
  });

  it('passes expectedEntityVersion: null when the work item is not in the local list', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    await hubRejectWorkItem({
      workItemId: 'wi-1',
      workItems: [],
      nonprofitId: 'org-1',
      currentUserId: 'user-1',
      currentMember: member,
      reload,
    });
    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: null });
    expect(logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action_name: 'work-item-reject', result: { success: true } }),
    );
  });

  it('saves a correction as a superseding entry (approver path)', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const resetEditing = vi.fn();
    await hubSaveMemoryCorrection({
      entry: { id: 'mem-1', content: 'Old', entity_version: 4, nonprofit_id: 'org-1' },
      nextContent: 'New corrected content',
      nonprofitId: 'org-1',
      currentUserId: 'user-1',
      currentMember: member,
      canManage: true,
      reload,
      resetEditing,
    });
    expect(createMemoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'New corrected content',
        status: 'approved',
        supersedes_id: 'mem-1',
      }),
    );
    expect(updateMemoryEntry).toHaveBeenCalledWith('mem-1', {
      status: 'superseded',
      expectedEntityVersion: 4,
    });
    expect(resetEditing).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it('downgrades a non-approver correction to a candidate', async () => {
    await hubSaveMemoryCorrection({
      entry: { id: 'mem-1', content: 'Old' },
      nextContent: 'New',
      nonprofitId: 'org-1',
      currentUserId: 'user-2',
      currentMember: { profile_id: 'user-2', role: 'staff' },
      canManage: false,
      reload: vi.fn().mockResolvedValue(undefined),
      resetEditing: vi.fn(),
    });
    expect(createMemoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'candidate', approved_by: null }),
    );
  });
});
