// @vitest-environment jsdom
import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  PhilLiveVoiceProvider,
  usePhilLiveVoiceContext,
  type PhilLiveVoiceControllerValue,
} from './PhilLiveVoiceContext';

describe('PhilLiveVoiceContext', () => {
  it('returns null outside a provider and exposes the shared live voice controller inside one', () => {
    const { result: standalone } = renderHook(() => usePhilLiveVoiceContext());
    expect(standalone.current).toBeNull();

    const controller: PhilLiveVoiceControllerValue = {
      sovereignVoiceEnabled: true,
      voiceEntitled: true,
      isLive: true,
      isConnecting: false,
      callStage: 'listening',
      isMuted: false,
      liveError: null,
      userTranscript: 'Hello Phil',
      assistantTranscript: 'Hi there',
      voicePersona: 'phil',
      setVoicePersona: vi.fn(),
      togglePersona: vi.fn(),
      onLiveVoiceClick: vi.fn(),
      toggleMute: vi.fn(),
      stopLive: vi.fn(),
      notice: null,
      dismissNotice: vi.fn(),
    };

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PhilLiveVoiceProvider value={controller}>{children}</PhilLiveVoiceProvider>
    );
    const { result: provided } = renderHook(() => usePhilLiveVoiceContext(), { wrapper });
    expect(provided.current).toBe(controller);
  });
});
