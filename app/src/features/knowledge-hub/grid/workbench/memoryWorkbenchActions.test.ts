import { renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  createMemoryEntry: vi.fn(),
  updateMemoryEntry: vi.fn(),
  logAction: vi.fn(),
}));

vi.mock('@api', () => ({
  intelligenceApi: apiMocks,
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ dashboardNonprofitId: 'np-dash', isAdminOrFounder: true }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-9' } }),
}));

import {
  isImeComposing,
  persistOrgMemoryFact,
  persistRuleActiveToggle,
  useMemoryWorkbenchEnv,
} from './memoryWorkbenchActions';

describe('memoryWorkbenchActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.createMemoryEntry.mockResolvedValue({ data: { id: 'mem-101' }, error: null });
    apiMocks.updateMemoryEntry.mockResolvedValue({ data: { id: 'r-1' }, error: null });
    apiMocks.logAction.mockResolvedValue({ data: null, error: null });
  });

  it('resolves fallback workspace context and optional receipt/query hooks without providers', async () => {
    const { result } = renderHook(() => useMemoryWorkbenchEnv());
    expect(result.current.nonprofitId).toBe('np-dash');
    expect(result.current.userId).toBe('u-9');
    expect(result.current.canManage).toBe(true);
    expect(result.current.receipt.success('ok')).toBe(0);
    await expect(result.current.invalidateMemory()).resolves.toBeUndefined();
  });

  it('persists verified org memory facts, logs audit action, and handles validation or API failures', async () => {
    const empty = await persistOrgMemoryFact({
      nonprofitId: 'np-1',
      userId: 'u-1',
      content: '   ',
      cardKey: 'who',
      facet: 'identity',
    });
    expect(empty.ok).toBe(false);

    const offline = await persistOrgMemoryFact({
      nonprofitId: '',
      userId: null,
      content: 'Local note',
      cardKey: 'who',
      facet: 'identity',
    });
    expect(offline.ok).toBe(true);

    const saved = await persistOrgMemoryFact({
      nonprofitId: 'np-1',
      userId: 'u-1',
      content: 'Verified 501(c)(3) status against IRS letter.',
      cardKey: 'files',
      facet: 'identity',
      pinned: true,
      citationSource: 'IRS Letter 2026',
    });
    expect(saved).toEqual({ ok: true, id: 'mem-101' });
    expect(apiMocks.createMemoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofit_id: 'np-1',
        status: 'approved',
        pinned: true,
      }),
    );
    expect(apiMocks.logAction).toHaveBeenCalledTimes(1);

    apiMocks.createMemoryEntry.mockResolvedValueOnce({ data: null, error: new Error('db down') });
    const failed = await persistOrgMemoryFact({
      nonprofitId: 'np-1',
      userId: 'u-1',
      content: 'Will fail',
      cardKey: 'who',
      facet: 'identity',
    });
    expect(failed.ok).toBe(false);
    expect(failed.errorMessage).toContain('Could not save');
  });

  it('persists house rule active state toggles and detects IME composition', async () => {
    const toggled = await persistRuleActiveToggle({
      entry: { id: 'r-1', entity_version: 3, structured_payload: { facet: 'working' } },
      nextActive: false,
    });
    expect(toggled).toEqual({ ok: true });
    expect(apiMocks.updateMemoryEntry).toHaveBeenCalledWith(
      'r-1',
      expect.objectContaining({
        status: 'inactive',
        expectedEntityVersion: 3,
        structured_payload: { facet: 'working', active: false },
      }),
    );

    apiMocks.updateMemoryEntry.mockRejectedValueOnce(new Error('network'));
    const failedToggle = await persistRuleActiveToggle({
      entry: { id: 'r-1' },
      nextActive: true,
    });
    expect(failedToggle.ok).toBe(false);

    expect(
      isImeComposing({
        nativeEvent: { isComposing: true, keyCode: 13 },
      } as unknown as KeyboardEvent<HTMLInputElement>),
    ).toBe(true);
    expect(
      isImeComposing({
        nativeEvent: { isComposing: false, keyCode: 229 },
      } as unknown as KeyboardEvent<HTMLInputElement>),
    ).toBe(true);
    expect(
      isImeComposing({
        nativeEvent: { isComposing: false, keyCode: 13 },
      } as unknown as KeyboardEvent<HTMLInputElement>),
    ).toBe(false);
  });
});
