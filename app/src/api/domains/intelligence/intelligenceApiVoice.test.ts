import { beforeEach, describe, expect, it, vi } from 'vitest';

const clientMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      auth: {
        getSession: () => clientMocks.getSession(),
      },
    },
    invoke: (...args: unknown[]) => clientMocks.invoke(...args),
  },
}));

import { intelligenceApiVoiceMethods, mintPhilVoiceSession } from './intelligenceApiVoice';

describe('mintPhilVoiceSession', () => {
  beforeEach(() => {
    clientMocks.getSession.mockReset();
    clientMocks.invoke.mockReset();
  });

  it('requires a signed-in Supabase session with an access token', async () => {
    clientMocks.getSession.mockResolvedValueOnce({ data: { session: null } });

    await expect(
      mintPhilVoiceSession({
        nonprofitId: 'np-1',
        conversationId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toThrow('Sign in required for voice');

    expect(clientMocks.invoke).not.toHaveBeenCalled();
  });

  it('mints a phil-voice.v1 pass and returns typed session credentials', async () => {
    clientMocks.getSession.mockResolvedValueOnce({
      data: { session: { access_token: 'jwt-access-token-123' } },
    });
    clientMocks.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        pass: 'v1.payload.sig',
        relayUrl: 'wss://voice.mindlight.studio/ws/voice',
        expiresAt: '2026-11-30T08:00:00.000Z',
        expiresInSeconds: 60,
        conversationId: '11111111-1111-4111-8111-111111111111',
        conversationExists: true,
        tier: 'plus',
        maxSessionSeconds: 900,
        monthlyMinutes: 120,
        voiceModel: 'phil-aws-voice-relay',
      },
      error: null,
    });

    const session = await mintPhilVoiceSession({
      nonprofitId: 'np-1',
      conversationId: '11111111-1111-4111-8111-111111111111',
    });

    expect(clientMocks.invoke).toHaveBeenCalledWith('phil-voice-token', {
      action: 'mint',
      nonprofitId: 'np-1',
      conversationId: '11111111-1111-4111-8111-111111111111',
    });
    expect(session).toEqual({
      pass: 'v1.payload.sig',
      relayUrl: 'wss://voice.mindlight.studio/ws/voice',
      conversationId: '11111111-1111-4111-8111-111111111111',
      accessToken: 'jwt-access-token-123',
      voiceModel: 'phil-aws-voice-relay',
      maxSessionSeconds: 900,
      monthlyMinutes: 120,
      expiresAt: '2026-11-30T08:00:00.000Z',
    });
  });

  it('rejects missing pass, missing relayUrl, or invoke errors cleanly', async () => {
    clientMocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'jwt-token' } },
    });

    clientMocks.invoke.mockResolvedValueOnce({
      data: null,
      error: new Error('Plan upgrade required'),
    });
    await expect(
      mintPhilVoiceSession({
        nonprofitId: 'np-1',
        conversationId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toThrow('Plan upgrade required');

    clientMocks.invoke.mockResolvedValueOnce({
      data: { ok: true, relayUrl: 'wss://voice.mindlight.studio/ws/voice' },
      error: null,
    });
    await expect(
      mintPhilVoiceSession({
        nonprofitId: 'np-1',
        conversationId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toThrow('Voice pass missing');

    clientMocks.invoke.mockResolvedValueOnce({
      data: { ok: true, pass: 'v1.payload.sig' },
      error: null,
    });
    await expect(
      mintPhilVoiceSession({
        nonprofitId: 'np-1',
        conversationId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toThrow('Sovereign voice endpoint missing');
  });
});

describe('intelligenceApiVoiceMethods', () => {
  beforeEach(() => {
    clientMocks.invoke.mockReset();
    clientMocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('keeps health, mint, and voiceMemoryAppend backward-compatible', async () => {
    const methods = intelligenceApiVoiceMethods();

    await methods.philVoiceHealth();
    expect(clientMocks.invoke).toHaveBeenCalledWith('phil-voice-token', { action: 'health' });

    await methods.philVoiceMint({
      nonprofitId: 'np-1',
      conversationId: '22222222-2222-4222-8222-222222222222',
      memoryQueryHint: 'grants',
    });
    expect(clientMocks.invoke).toHaveBeenCalledWith('phil-voice-token', {
      action: 'mint',
      nonprofitId: 'np-1',
      conversationId: '22222222-2222-4222-8222-222222222222',
      memoryQueryHint: 'grants',
    });

    await methods.philVoiceMemoryAppend({ summary: 'Recap note' });
    expect(clientMocks.invoke).toHaveBeenCalledWith('phil-voice-token', {
      action: 'voiceMemoryAppend',
      summary: 'Recap note',
    });
  });
});
