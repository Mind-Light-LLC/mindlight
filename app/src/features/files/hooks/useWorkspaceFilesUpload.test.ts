import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FOLDER_ID } from '@lib/disciplines';
import { MAX_WORKSPACE_FILE_SIZE } from '@lib/uploadGuard';
import {
  UNFILED_TARGET,
  useWorkspaceFilesUpload,
  type UploadItemStatus,
} from './useWorkspaceFilesUpload';

const uploadWorkspaceFileMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock('@api', () => ({
  uploadWorkspaceFile: (...args: unknown[]) => uploadWorkspaceFileMock(...args),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: (...args: unknown[]) => toastErrorMock(...args),
    info: vi.fn(),
  }),
}));

function makePdf(name = 'proposal.pdf'): File {
  return new File(['%PDF-1.4 sample'], name, { type: 'application/pdf' });
}

beforeEach(() => {
  uploadWorkspaceFileMock.mockReset();
  toastErrorMock.mockReset();
});

describe('useWorkspaceFilesUpload', () => {
  it('returns false immediately when nonprofitId is empty', async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useWorkspaceFilesUpload('', onSuccess));

    let ok = true;
    await act(async () => {
      ok = await result.current.upload(makePdf(), UNFILED_TARGET);
    });

    expect(ok).toBe(false);
    expect(uploadWorkspaceFileMock).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('preserves Unfiled as null discipline and folder without smoothing into a default', async () => {
    uploadWorkspaceFileMock.mockResolvedValue({ data: { id: 'wf-1' }, error: null });
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useWorkspaceFilesUpload('org-1', onSuccess));

    const file = makePdf('scan.pdf');
    let ok = false;
    await act(async () => {
      ok = await result.current.upload(file, UNFILED_TARGET);
    });

    expect(ok).toBe(true);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(uploadWorkspaceFileMock).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      file,
      source: 'files_panel',
      discipline: null,
      folder: null,
    });
  });

  it('keeps valid discipline folders and falls back to DEFAULT_FOLDER_ID for unknown folders', async () => {
    uploadWorkspaceFileMock.mockResolvedValue({ data: { id: 'wf-2' }, error: null });
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useWorkspaceFilesUpload('org-1', onSuccess));

    await act(async () => {
      await result.current.upload(makePdf('budget.pdf'), {
        discipline: 'finances',
        folder: 'budgets',
      });
      await result.current.upload(makePdf('misc.pdf'), {
        discipline: 'finances',
        folder: 'not-a-real-folder',
      });
    });

    expect(uploadWorkspaceFileMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ discipline: 'finances', folder: 'budgets' }),
    );
    expect(uploadWorkspaceFileMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ discipline: 'finances', folder: DEFAULT_FOLDER_ID }),
    );
  });

  it('records validation or API errors and clears them on clearUploadError', async () => {
    uploadWorkspaceFileMock.mockResolvedValue({
      data: null,
      error: { message: 'Storage quota reached.' },
    });
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useWorkspaceFilesUpload('org-1', onSuccess));

    // Oversized file triggers uploadGuard rejection before hitting API.
    const oversizedFile = new File(['x'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversizedFile, 'size', { value: MAX_WORKSPACE_FILE_SIZE + 1024 });
    await act(async () => {
      const ok = await result.current.upload(oversizedFile, UNFILED_TARGET);
      expect(ok).toBe(false);
    });
    expect(result.current.uploadError).toBeTruthy();
    expect(uploadWorkspaceFileMock).not.toHaveBeenCalled();

    // Valid file that fails on the API write surfaces the API error.
    await act(async () => {
      const ok = await result.current.upload(makePdf(), UNFILED_TARGET);
      expect(ok).toBe(false);
    });
    expect(result.current.uploadError).toBe('Storage quota reached.');

    act(() => {
      result.current.clearUploadError();
    });
    expect(result.current.uploadError).toBeNull();
  });

  it('uploads batches sequentially, emits per-item statuses, and refreshes once when any succeed', async () => {
    uploadWorkspaceFileMock
      .mockResolvedValueOnce({ data: { id: 'wf-a' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Network timeout.' } })
      .mockResolvedValueOnce({ data: { id: 'wf-c' }, error: null });

    const onSuccess = vi.fn();
    const { result } = renderHook(() => useWorkspaceFilesUpload('org-1', onSuccess));
    const transitions: Array<[number, UploadItemStatus, string | null]> = [];

    let summary = { savedCount: 0, failedCount: 0 };
    await act(async () => {
      summary = await result.current.uploadBatch(
        [
          {
            file: makePdf('a.pdf'),
            target: { discipline: 'development', folder: 'grant-proposals' },
          },
          { file: makePdf('b.pdf'), target: UNFILED_TARGET },
          { file: makePdf('c.pdf'), target: { discipline: 'finances', folder: 'budgets' } },
        ],
        (index, status, errorMessage) => {
          transitions.push([index, status, errorMessage]);
        },
      );
    });

    expect(summary).toEqual({ savedCount: 2, failedCount: 1 });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.uploadError).toBe('Network timeout.');
    expect(transitions).toEqual([
      [0, 'uploading', null],
      [0, 'saved', null],
      [1, 'uploading', null],
      [1, 'error', 'Network timeout.'],
      [2, 'uploading', null],
      [2, 'saved', null],
    ]);
  });
});
