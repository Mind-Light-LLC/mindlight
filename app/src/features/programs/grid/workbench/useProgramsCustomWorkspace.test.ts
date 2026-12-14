import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useProgramsCustomWorkspace } from './useProgramsCustomWorkspace';

afterEach(() => {
  window.localStorage.clear();
});

describe('useProgramsCustomWorkspace', () => {
  it('reads stored custom workspace and updates when ml-custom-workspace-changed dispatches', () => {
    window.localStorage.setItem(
      'ml_active_custom_workspace_v1',
      JSON.stringify({ id: 'pantry', label: 'Pantry Ops' }),
    );
    const { result } = renderHook(() => useProgramsCustomWorkspace());
    expect(result.current).toEqual({ id: 'pantry', label: 'Pantry Ops' });

    act(() => {
      window.localStorage.removeItem('ml_active_custom_workspace_v1');
      window.dispatchEvent(new CustomEvent('ml-custom-workspace-changed', { detail: null }));
    });
    expect(result.current).toBeNull();
  });

  it('enriches active custom workspace with iconId, colorId, and pageId when metadata updates', () => {
    window.localStorage.setItem(
      'ml_active_custom_workspace_v1',
      JSON.stringify({ id: 'custom:programs:cases', label: 'Case Management' }),
    );
    window.localStorage.setItem(
      'ml_active_custom_workspace_meta_v1',
      JSON.stringify({
        id: 'custom:programs:cases',
        label: 'Case Management',
        pageId: 'page-1',
        iconId: 'cases',
        colorId: 'cases',
      }),
    );
    const { result } = renderHook(() => useProgramsCustomWorkspace());
    expect(result.current).toEqual({
      id: 'custom:programs:cases',
      label: 'Case Management',
      pageId: 'page-1',
      iconId: 'cases',
      colorId: 'cases',
    });
  });
});
