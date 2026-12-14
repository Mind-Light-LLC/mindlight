import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { meetsTierRequirement } from '@lib/tierLimits';
import { PHIL_VOICE_MIN_TIER } from '../constants/philVoice';
import { usePhilVoiceEntitlement } from './usePhilVoiceEntitlement';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}));

import { useWorkspace } from '@contexts/WorkspaceContext';

type WorkspaceSlice = Pick<
  ReturnType<typeof useWorkspace>,
  'meetsTierRequirement' | 'canBypassTierLimits'
>;

/** Workspace on `plan`, using the real manifest tier ranking. */
function mockWorkspaceOnPlan(plan: string, canBypassTierLimits = false): void {
  vi.mocked(useWorkspace).mockReturnValue({
    meetsTierRequirement: (required: string) => meetsTierRequirement(plan, required),
    canBypassTierLimits,
  } as WorkspaceSlice as ReturnType<typeof useWorkspace>);
}

describe('usePhilVoiceEntitlement', () => {
  beforeEach(() => {
    vi.mocked(useWorkspace).mockReset();
  });

  it('gates voice at the plus tier', () => {
    expect(PHIL_VOICE_MIN_TIER).toBe('plus');
  });

  it('is true when tier limits are bypassed', () => {
    mockWorkspaceOnPlan('free', true);
    const { result } = renderHook(() => usePhilVoiceEntitlement());
    expect(result.current.voiceEntitled).toBe(true);
  });

  it.each(['plus', 'pro', 'verified', 'verified_partner', 'enterprise'])(
    'is true for a %s workspace',
    (plan) => {
      mockWorkspaceOnPlan(plan);
      const { result } = renderHook(() => usePhilVoiceEntitlement());
      expect(result.current.voiceEntitled).toBe(true);
    },
  );

  it.each(['free', 'discovery'])('is false for a %s workspace without bypass', (plan) => {
    mockWorkspaceOnPlan(plan);
    const { result } = renderHook(() => usePhilVoiceEntitlement());
    expect(result.current.voiceEntitled).toBe(false);
  });

  it('is false when the workspace exposes no tier check', () => {
    vi.mocked(useWorkspace).mockReturnValue({
      canBypassTierLimits: false,
    } as WorkspaceSlice as ReturnType<typeof useWorkspace>);
    const { result } = renderHook(() => usePhilVoiceEntitlement());
    expect(result.current.voiceEntitled).toBe(false);
  });
});
