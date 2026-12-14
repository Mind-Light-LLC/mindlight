import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// Mock @features/phil module
const mockConsume = vi.fn();
vi.mock('@features/phil', () => ({
  consumePhilUiActionHandoff: (predicate: any) => mockConsume(predicate),
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
}));

import { useProgramPhilActionHandoff } from './useProgramPhilActionHandoff';
import { PHIL_UI_ACTION_EVENT } from '@features/phil';

describe('useProgramPhilActionHandoff', () => {
  const defaultProps = {
    setActiveTab: vi.fn(),
    setEditingProgram: vi.fn(),
    setSeedProgram: vi.fn(),
    setWizardOpen: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('consumes pending program creation flow actions during initialization', () => {
    const mockAction = {
      type: 'open_creation_flow',
      entityKind: 'program',
      prefill: { name: 'Prefilled Program Name' },
    };
    mockConsume.mockReturnValueOnce(mockAction);

    renderHook(() => useProgramPhilActionHandoff(defaultProps));

    // Verify predicate check function was called
    expect(mockConsume).toHaveBeenCalled();
    const predicate = mockConsume.mock.calls[0][0];
    expect(predicate({ type: 'open_creation_flow', entityKind: 'program' })).toBe(true);
    expect(predicate({ type: 'other', entityKind: 'program' })).toBe(false);

    // Verify all callbacks were called properly
    expect(defaultProps.setActiveTab).toHaveBeenCalledWith('directory');
    expect(defaultProps.setEditingProgram).toHaveBeenCalledWith(null);
    expect(defaultProps.setSeedProgram).toHaveBeenCalledWith(mockAction.prefill);
    expect(defaultProps.setWizardOpen).toHaveBeenCalledWith(true);
  });

  it('ignores other pending actions during initialization', () => {
    mockConsume.mockReturnValueOnce(null);

    renderHook(() => useProgramPhilActionHandoff(defaultProps));

    expect(defaultProps.setActiveTab).not.toHaveBeenCalled();
    expect(defaultProps.setEditingProgram).not.toHaveBeenCalled();
    expect(defaultProps.setSeedProgram).not.toHaveBeenCalled();
    expect(defaultProps.setWizardOpen).not.toHaveBeenCalled();
  });

  it('responds to dispatch events with matching action parameters', () => {
    mockConsume.mockReturnValueOnce(null);

    renderHook(() => useProgramPhilActionHandoff(defaultProps));

    const mockAction = {
      type: 'open_creation_flow',
      entityKind: 'program',
      prefill: { name: 'Realtime Seeding' },
    };

    window.dispatchEvent(
      new CustomEvent(PHIL_UI_ACTION_EVENT, {
        detail: { action: mockAction },
      }),
    );

    expect(defaultProps.setActiveTab).toHaveBeenCalledWith('directory');
    expect(defaultProps.setEditingProgram).toHaveBeenCalledWith(null);
    expect(defaultProps.setSeedProgram).toHaveBeenCalledWith(mockAction.prefill);
    expect(defaultProps.setWizardOpen).toHaveBeenCalledWith(true);
  });

  it('ignores dispatch events with mismatched actions', () => {
    mockConsume.mockReturnValueOnce(null);

    renderHook(() => useProgramPhilActionHandoff(defaultProps));

    const wrongAction = {
      type: 'open_creation_flow',
      entityKind: 'campaign',
    };

    window.dispatchEvent(
      new CustomEvent(PHIL_UI_ACTION_EVENT, {
        detail: { action: wrongAction },
      }),
    );

    expect(defaultProps.setActiveTab).not.toHaveBeenCalled();
  });

  it('cleans up the window event listener when the hook unmounts', () => {
    mockConsume.mockReturnValueOnce(null);

    const { unmount } = renderHook(() => useProgramPhilActionHandoff(defaultProps));

    unmount();

    const mockAction = {
      type: 'open_creation_flow',
      entityKind: 'program',
    };

    window.dispatchEvent(
      new CustomEvent(PHIL_UI_ACTION_EVENT, {
        detail: { action: mockAction },
      }),
    );

    // Should not be called because it unmounted and removed the listener
    expect(defaultProps.setActiveTab).not.toHaveBeenCalled();
  });
});
