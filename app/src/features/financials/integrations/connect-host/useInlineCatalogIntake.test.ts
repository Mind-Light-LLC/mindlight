import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHIL_OPEN_FILE_UPLOAD_EVENT } from '@features/phil';
import { useInlineCatalogIntake } from './useInlineCatalogIntake';

describe('useInlineCatalogIntake', () => {
  it('resolves catalog specs and synthesizes a typed fallback spec for unknown providers', () => {
    const known = renderHook(() =>
      useInlineCatalogIntake({
        provider: 'keela',
        nonprofitId: 'np-1',
        onConnected: vi.fn(),
        onCancel: vi.fn(),
      }),
    );
    expect(known.result.current.spec.key).toBe('keela');

    const unknown = renderHook(() =>
      useInlineCatalogIntake({
        provider: 'customledger',
        nonprofitId: 'np-1',
        onConnected: vi.fn(),
        onCancel: vi.fn(),
      }),
    );
    expect(unknown.result.current.spec.key).toBe('customledger');
    expect(unknown.result.current.spec.name).toBe('Customledger');
    expect(unknown.result.current.spec.connect).toBe('import');
  });

  it('blocks CSV preview on unclaimed workspaces and dispatches document upload fallback', async () => {
    const onCancel = vi.fn();
    const { result } = renderHook(() =>
      useInlineCatalogIntake({
        provider: 'keela',
        nonprofitId: 'unclaimed-user-dashboard',
        onConnected: vi.fn(),
        onCancel,
      }),
    );

    const fakeFile = new File(['a,b\n1,2'], 'export.csv', { type: 'text/csv' });
    await act(async () => {
      await result.current.handleFileSelected({
        target: { files: [fakeFile], value: 'export.csv' },
      } as unknown as React.ChangeEvent<HTMLInputElement>);
    });

    expect(result.current.errorMessage).toMatch(/Register or claim your workspace/i);

    const events: Event[] = [];
    const onUpload = (ev: Event) => events.push(ev);
    window.addEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, onUpload);
    act(() => {
      result.current.handleOpenDocumentUpload();
    });
    window.removeEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, onUpload);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
  });
});
