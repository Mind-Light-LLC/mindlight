import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { deleteApplication, processFile, commitStaged, discardStaged, clearDocument } = vi.hoisted(
  () => ({
    deleteApplication: vi.fn(),
    processFile: vi.fn(),
    commitStaged: vi.fn(),
    discardStaged: vi.fn(),
    clearDocument: vi.fn(),
  }),
);

let capturedOnComplete: ((payload: unknown) => void) | null = null;

vi.mock('@api', () => ({
  grantsApi: {
    deleteApplication,
  },
}));

vi.mock('./useGrantNofoIntake', () => ({
  useGrantNofoIntake: ({ onComplete }: { onComplete: (payload: unknown) => void }) => {
    capturedOnComplete = onComplete;
    return {
      status: 'done',
      error: null,
      document: null,
      processFile,
      handleFiles: vi.fn(),
      commitStaged,
      discardStaged,
      reset: vi.fn(),
      clearDocument,
      isBusy: false,
    };
  },
}));

import { useNofoIntakeRun } from './useNofoIntakeRun';

describe('useNofoIntakeRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedOnComplete = null;
    deleteApplication.mockResolvedValue({ error: null });
    commitStaged.mockResolvedValue({
      applicationId: 'app-committed',
      grantTitle: 'Committed Grant',
      stepOutcomes: [],
    });
    discardStaged.mockResolvedValue(undefined);
  });

  it('commits staged work item on accept and opens the created application', async () => {
    const onChanged = vi.fn();
    const onOpenApplication = vi.fn();
    const { result } = renderHook(() =>
      useNofoIntakeRun({ nonprofitId: 'np-1', onChanged, onOpenApplication }),
    );

    act(() => {
      result.current.startIntake(new File(['pdf'], 'nofo.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: '',
        stagedWorkItemId: 'wi-1',
        grantTitle: 'Staged Grant',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    await act(async () => {
      await result.current.accept();
    });

    expect(commitStaged).toHaveBeenCalledWith('wi-1');
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onOpenApplication).toHaveBeenCalledWith('app-committed');
    expect(result.current.run).toBeNull();
  });

  it('keeps run open and surfaces error when commitStaged throws', async () => {
    commitStaged.mockRejectedValue(new Error('Approver role required.'));
    const onChanged = vi.fn();
    const onOpenApplication = vi.fn();
    const { result } = renderHook(() =>
      useNofoIntakeRun({ nonprofitId: 'np-1', onChanged, onOpenApplication }),
    );

    act(() => {
      result.current.startIntake(new File(['pdf'], 'nofo.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: '',
        stagedWorkItemId: 'wi-2',
        grantTitle: 'Staged Grant',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    await act(async () => {
      await result.current.accept();
    });

    expect(onOpenApplication).not.toHaveBeenCalled();
    expect(result.current.run?.errorMessage).toBe('Approver role required.');
  });

  it('rejects staged work item on discard without deleting an application', async () => {
    const onChanged = vi.fn();
    const onOpenApplication = vi.fn();
    const { result } = renderHook(() =>
      useNofoIntakeRun({ nonprofitId: 'np-1', onChanged, onOpenApplication }),
    );

    act(() => {
      result.current.startIntake(new File(['pdf'], 'nofo.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: '',
        stagedWorkItemId: 'wi-3',
        grantTitle: 'Staged Grant',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    await act(async () => {
      await result.current.discard();
    });

    expect(discardStaged).toHaveBeenCalledWith('wi-3');
    expect(deleteApplication).not.toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(result.current.run).toBeNull();
  });

  it('preserves legacy applicationId accept and discard behavior', async () => {
    const onChanged = vi.fn();
    const onOpenApplication = vi.fn();
    const { result } = renderHook(() =>
      useNofoIntakeRun({ nonprofitId: 'np-1', onChanged, onOpenApplication }),
    );

    act(() => {
      result.current.startIntake(new File(['pdf'], 'legacy.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: 'app-9',
        grantTitle: 'Legacy Grant',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    await act(async () => {
      await result.current.accept();
    });
    expect(commitStaged).not.toHaveBeenCalled();
    expect(onOpenApplication).toHaveBeenCalledWith('app-9');

    act(() => {
      result.current.startIntake(new File(['pdf'], 'legacy2.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: 'app-10',
        grantTitle: 'Legacy Grant 2',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    await act(async () => {
      await result.current.discard();
    });
    expect(deleteApplication).toHaveBeenCalledWith('app-10');
    expect(discardStaged).not.toHaveBeenCalled();
  });

  it('prevents double-click duplicate accept calls while commitStaged is in flight', async () => {
    let resolveCommit: ((val: unknown) => void) | null = null;
    commitStaged.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCommit = resolve;
        }),
    );

    const onChanged = vi.fn();
    const onOpenApplication = vi.fn();
    const { result } = renderHook(() =>
      useNofoIntakeRun({ nonprofitId: 'np-1', onChanged, onOpenApplication }),
    );

    act(() => {
      result.current.startIntake(new File(['pdf'], 'nofo.pdf', { type: 'application/pdf' }));
      capturedOnComplete?.({
        applicationId: '',
        stagedWorkItemId: 'wi-double',
        grantTitle: 'Staged Grant',
        eligibility: null,
        eligibilityError: null,
        stepOutcomes: [],
      });
    });

    let p1: Promise<void> | undefined;
    let p2: Promise<void> | undefined;
    act(() => {
      p1 = result.current.accept();
      p2 = result.current.accept();
    });

    expect(result.current.isCommitting).toBe(true);
    expect(commitStaged).toHaveBeenCalledTimes(1);

    // retry() and startIntake() are also blocked while commitStaged is in flight.
    act(() => {
      result.current.retry();
      result.current.startIntake(new File(['pdf'], 'second.pdf', { type: 'application/pdf' }));
    });
    expect(processFile).toHaveBeenCalledTimes(1);
    expect(result.current.settled?.stagedWorkItemId).toBe('wi-double');

    await act(async () => {
      resolveCommit?.({
        applicationId: 'app-single',
        grantTitle: 'Staged Grant',
        stepOutcomes: [],
      });
      await Promise.all([p1, p2]);
    });

    expect(result.current.isCommitting).toBe(false);
    expect(commitStaged).toHaveBeenCalledTimes(1);
    expect(onOpenApplication).toHaveBeenCalledTimes(1);
    expect(onOpenApplication).toHaveBeenCalledWith('app-single');
  });
});
