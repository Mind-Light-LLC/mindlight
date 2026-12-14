import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  useFormDraft,
  type FormDraftSubmitHandler,
  type FormDraftSubmitOutcome,
  type UseFormDraftResult,
} from './useFormDraft';

interface GrantNoteDraft extends Record<string, unknown> {
  title: string;
  amount: number;
  restricted: boolean;
}

const INITIAL_DRAFT: GrantNoteDraft = {
  title: 'Community Food Grant',
  amount: 25000,
  restricted: false,
};

describe('useFormDraft', () => {
  it('tracks single-field updates, multi-field patches, and dirty state accurately', () => {
    const { result } = renderHook((): UseFormDraftResult<GrantNoteDraft> =>
      useFormDraft(INITIAL_DRAFT),
    );

    expect(result.current.values).toEqual(INITIAL_DRAFT);
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.submitError).toBeNull();

    act(() => {
      result.current.setField('title', 'Updated Grant Title');
    });
    expect(result.current.values.title).toBe('Updated Grant Title');
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.setField('title', INITIAL_DRAFT.title);
    });
    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.patchValues({ amount: 50000, restricted: true });
    });
    expect(result.current.values).toEqual({
      title: 'Community Food Grant',
      amount: 50000,
      restricted: true,
    });
    expect(result.current.isDirty).toBe(true);
  });

  it('resets back to baseline or replaces baseline when given new initial values', () => {
    const { result } = renderHook(() => useFormDraft(INITIAL_DRAFT));

    act(() => {
      result.current.setField('amount', 99000);
    });
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.reset();
    });
    expect(result.current.values).toEqual(INITIAL_DRAFT);
    expect(result.current.isDirty).toBe(false);

    const nextBaseline: GrantNoteDraft = {
      title: 'Youth Arts Award',
      amount: 12000,
      restricted: true,
    };
    act(() => {
      result.current.reset(nextBaseline);
    });
    expect(result.current.values).toEqual(nextBaseline);
    expect(result.current.isDirty).toBe(false);
  });

  it('checks { error } results on submit and surfaces failures without clearing dirty state', async () => {
    const { result } = renderHook(() => useFormDraft(INITIAL_DRAFT));

    act(() => {
      result.current.setField('title', 'Failing Save');
    });

    const failingHandler: FormDraftSubmitHandler<GrantNoteDraft> = vi.fn(
      async (): Promise<FormDraftSubmitOutcome> => ({
        error: { message: 'Permission denied by RLS' },
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.submit(failingHandler);
    });

    expect(ok).toBe(false);
    expect(failingHandler).toHaveBeenCalledWith({
      title: 'Failing Save',
      amount: 25000,
      restricted: false,
    });
    expect(result.current.submitError).toBe('Permission denied by RLS');
    expect(result.current.isDirty).toBe(true);
    expect(result.current.isSubmitting).toBe(false);

    act(() => {
      result.current.reset();
    });
    expect(result.current.submitError).toBeNull();
  });

  it('catches thrown errors and commits clean baseline when submit succeeds', async () => {
    const { result } = renderHook(() => useFormDraft(INITIAL_DRAFT));

    act(() => {
      result.current.setField('amount', 30000);
    });

    let thrownOk = true;
    await act(async () => {
      thrownOk = await result.current.submit(async () => {
        throw new Error('Edge function unreachable');
      });
    });
    expect(thrownOk).toBe(false);
    expect(result.current.submitError).toBe('Edge function unreachable');
    expect(result.current.isDirty).toBe(true);

    let fallbackOk = true;
    await act(async () => {
      fallbackOk = await result.current.submit(async () => ({ error: {} }));
    });
    expect(fallbackOk).toBe(false);
    expect(result.current.submitError).toBe('Could not save changes.');

    let savedOk = false;
    await act(async () => {
      savedOk = await result.current.submit(async () => ({ error: null }));
    });
    expect(savedOk).toBe(true);
    expect(result.current.submitError).toBeNull();
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
  });
});
