import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_LOADED, createFixtureStoreSharingPort } from './storeSharing.fixtures';
import type { StoreSharingPort } from './storeSharingTypes';

const toastMock = {
  info: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
};
const confirmMock = vi.fn(async () => true);

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));
vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => confirmMock,
}));

import { unavailableStoreSharingPort, useStoreSharing } from './useStoreSharing';

describe('useStoreSharing', () => {
  beforeEach(() => {
    toastMock.info.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    confirmMock.mockReset();
    confirmMock.mockResolvedValue(true);
  });

  it('transitions to not-connected with the default unavailable port', async () => {
    const { result } = renderHook(() => useStoreSharing('org-1', unavailableStoreSharingPort));
    await waitFor(() => expect(result.current.status).toBe('not-connected'));
    expect(result.current.snapshot).toBeNull();
  });

  it('loads snapshot and handles load error', async () => {
    const port = createFixtureStoreSharingPort(FIXTURE_LOADED);
    const { result } = renderHook(() => useStoreSharing('org-1', port));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.snapshot?.workspaces).toHaveLength(3);

    const failingPort: StoreSharingPort = {
      ...port,
      load: vi.fn(async () => ({ data: null, error: new Error('network down') })),
    };
    const { result: errResult } = renderHook(() => useStoreSharing('org-1', failingPort));
    await waitFor(() => expect(errResult.current.status).toBe('error'));
    expect(errResult.current.snapshot).toBeNull();
  });

  it('optimistically updates a setting and rolls back with error toast on failure', async () => {
    const basePort = createFixtureStoreSharingPort(FIXTURE_LOADED);
    let rejectSave!: (err: Error) => void;
    const port: StoreSharingPort = {
      ...basePort,
      saveSettings: vi.fn(
        () =>
          new Promise((_, reject) => {
            rejectSave = reject;
          }),
      ),
    };

    const { result } = renderHook(() => useStoreSharing('org-1', port));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.snapshot?.settings.staffMayStartFromStore).toBe(true);

    let pendingPromise!: Promise<void>;
    act(() => {
      pendingPromise = result.current.setSetting('staffMayStartFromStore', false);
    });
    expect(result.current.snapshot?.settings.staffMayStartFromStore).toBe(false);
    expect(result.current.pendingSettings.staffMayStartFromStore).toBe(true);

    await act(async () => {
      rejectSave(new Error('save failed'));
      await pendingPromise;
    });

    expect(result.current.snapshot?.settings.staffMayStartFromStore).toBe(true);
    expect(result.current.pendingSettings.staffMayStartFromStore).toBe(false);
    expect(toastMock.error).toHaveBeenCalledWith(
      'Could not save that setting. It is back to how it was.',
    );
  });

  it('asks for confirmation before enabling neverListPublicly when listed or in-review packs exist', async () => {
    const basePort = createFixtureStoreSharingPort(FIXTURE_LOADED);
    const saveSpy = vi.fn(basePort.saveSettings);
    const port: StoreSharingPort = { ...basePort, saveSettings: saveSpy };

    confirmMock.mockResolvedValueOnce(false);
    const { result } = renderHook(() => useStoreSharing('org-1', port));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      await result.current.setSetting('neverListPublicly', true);
    });
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(result.current.snapshot?.settings.neverListPublicly).toBe(false);

    confirmMock.mockResolvedValueOnce(true);
    await act(async () => {
      await result.current.setSetting('neverListPublicly', true);
    });
    expect(saveSpy).toHaveBeenCalledWith('org-1', { neverListPublicly: true });
    expect(result.current.snapshot?.settings.neverListPublicly).toBe(true);
  });

  it('submits for review and withdraws without optimistic flicker and blocks double clicks', async () => {
    const basePort = createFixtureStoreSharingPort(FIXTURE_LOADED);
    const withdrawSpy = vi.fn(basePort.withdraw);
    const submitSpy = vi.fn(basePort.submitForReview);
    const port: StoreSharingPort = {
      ...basePort,
      withdraw: withdrawSpy,
      submitForReview: submitSpy,
    };

    const { result } = renderHook(() => useStoreSharing('org-1', port));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      await Promise.all([
        result.current.withdraw('ws-landlord-outreach'),
        result.current.withdraw('ws-landlord-outreach'),
      ]);
    });
    expect(withdrawSpy).toHaveBeenCalledTimes(1);
    expect(
      result.current.snapshot?.workspaces.find((w) => w.id === 'ws-landlord-outreach')?.status,
    ).toBe('draft');
    expect(toastMock.success).toHaveBeenCalledWith(
      'Landlord Outreach withdrawn. It is a draft again.',
    );

    await act(async () => {
      await result.current.submitForReview('ws-landlord-outreach', {
        noClientInfo: true,
        acceptedTerms: true,
      });
    });
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(
      result.current.snapshot?.workspaces.find((w) => w.id === 'ws-landlord-outreach')?.status,
    ).toBe('submitted');
  });
});
