import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { parseSelectionFromTab, useGrantWorkspaceV2 } from './useGrantWorkspaceV2';

describe('parseSelectionFromTab', () => {
  it('returns null for a bare grants tab', () => {
    expect(parseSelectionFromTab('grants')).toBeNull();
  });
  it('returns the application id from grants:<id>', () => {
    expect(parseSelectionFromTab('grants:abc-123')).toBe('abc-123');
  });
  it('returns null for a different tab root', () => {
    expect(parseSelectionFromTab('donors:abc')).toBeNull();
  });
  it('reads the application from a grants:<id>:<stage> address (D1.5c) and ignores the stage', () => {
    expect(parseSelectionFromTab('grants:abc-123:audit')).toBe('abc-123');
  });
  it('never mistakes a lens for an application (grants:library is the Answer Library)', () => {
    // Until 2026-09-02 this opened the not-found grant screen for an
    // application named "library", for a target Phil is allowed to stage.
    expect(parseSelectionFromTab('grants:library')).toBeNull();
    expect(parseSelectionFromTab('grants:applications')).toBeNull();
    expect(parseSelectionFromTab('grants:audit')).toBeNull();
  });
  it('returns null for null, undefined, or an empty id', () => {
    expect(parseSelectionFromTab(null)).toBeNull();
    expect(parseSelectionFromTab(undefined)).toBeNull();
    expect(parseSelectionFromTab('grants:')).toBeNull();
    expect(parseSelectionFromTab('grants:   ')).toBeNull();
  });
});

describe('useGrantWorkspaceV2', () => {
  it('starts on the portfolio with the applications lens', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    expect(result.current.screen).toBe('portfolio');
    expect(result.current.lens).toBe('applications');
    expect(result.current.selectedApplicationId).toBeNull();
  });

  it('switches the lens', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.setLens('approvals'));
    expect(result.current.lens).toBe('approvals');
  });

  it('ignores an invalid lens value', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.setLens('bogus' as 'approvals'));
    expect(result.current.lens).toBe('applications');
  });

  it('no longer accepts the folded-in timeline lens', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.setLens('timeline' as 'approvals'));
    expect(result.current.lens).toBe('applications');
  });

  it('opens an application and routes to the grant screen', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.openApplication('app-7'));
    expect(result.current.screen).toBe('grant');
    expect(result.current.selectedApplicationId).toBe('app-7');
  });

  it('accepts work-ready grouped subtabs and rejects removed shells', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.setLens('playbooks'));
    expect(result.current.lens).toBe('playbooks');
    act(() => result.current.setLens('audit'));
    expect(result.current.lens).toBe('audit');
    act(() => result.current.setLens('sources' as 'audit'));
    expect(result.current.lens).toBe('audit');
  });

  it('keeps the lens when drilling in and back', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.setLens('library'));
    act(() => result.current.openApplication('app-7'));
    act(() => result.current.backToPortfolio());
    expect(result.current.screen).toBe('portfolio');
    expect(result.current.lens).toBe('library');
    expect(result.current.selectedApplicationId).toBeNull();
  });

  it('ignores an empty application id', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2());
    act(() => result.current.openApplication('   '));
    expect(result.current.screen).toBe('portfolio');
  });

  it('hydrates the selection from an initial grants:<id> tab', () => {
    const { result } = renderHook(() => useGrantWorkspaceV2({ initialTab: 'grants:seed-1' }));
    expect(result.current.screen).toBe('grant');
    expect(result.current.selectedApplicationId).toBe('seed-1');
  });
});

describe('useGrantWorkspaceV2 with a controlled lens (D1.5b)', () => {
  it('reads the lens from the caller and reports changes instead of holding them', () => {
    const onLensChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ lens }: { lens: 'applications' | 'library' }) =>
        useGrantWorkspaceV2({ lens, onLensChange }),
      { initialProps: { lens: 'applications' as const } },
    );
    expect(result.current.lens).toBe('applications');
    act(() => result.current.setLens('library'));
    expect(onLensChange).toHaveBeenCalledWith('library');
    // Uncommitted until the owner re-renders with the new value.
    expect(result.current.lens).toBe('applications');
    rerender({ lens: 'library' });
    expect(result.current.lens).toBe('library');
  });

  it('still rejects an invalid lens before reporting it', () => {
    const onLensChange = vi.fn();
    const { result } = renderHook(() =>
      useGrantWorkspaceV2({ lens: 'applications', onLensChange }),
    );
    act(() => result.current.setLens('bogus' as 'applications'));
    expect(onLensChange).not.toHaveBeenCalled();
  });
});
