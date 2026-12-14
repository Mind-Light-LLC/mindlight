import api from '@api/client';

export interface MintPhilVoiceSessionParams {
  nonprofitId: string;
  conversationId: string;
}

export interface MintedPhilVoiceSession {
  pass: string;
  relayUrl: string;
  conversationId: string;
  accessToken: string;
  voiceModel: string;
  maxSessionSeconds: number | null;
  monthlyMinutes: number | null;
  expiresAt: string;
}

function extractVoiceInvokeError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (typeof err === 'string' && err.trim()) return err.trim();
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message.trim();
  }
  return fallback;
}

export async function mintPhilVoiceSession(
  params: MintPhilVoiceSessionParams,
): Promise<MintedPhilVoiceSession> {
  const nonprofitId = params.nonprofitId.trim();
  const conversationId = params.conversationId.trim();
  if (!nonprofitId) throw new Error('Select a workspace first.');
  if (!conversationId) throw new Error('conversationId is required');

  const sessionRes = await api.supabase.auth.getSession();
  const accessToken = sessionRes?.data?.session?.access_token?.trim() ?? '';
  if (!accessToken) {
    throw new Error('Sign in required for voice');
  }

  const { data, error } = await api.invoke('phil-voice-token', {
    action: 'mint',
    nonprofitId,
    conversationId,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(extractVoiceInvokeError(error, 'Could not start voice session'));
  }

  const rec = data as Record<string, unknown>;
  if (rec.ok === false) {
    const reason =
      typeof rec.error === 'string' && rec.error.trim()
        ? rec.error.trim()
        : 'Could not start voice session';
    throw new Error(reason);
  }

  const pass = typeof rec.pass === 'string' ? rec.pass.trim() : '';
  if (!pass) throw new Error('Voice pass missing');

  const relayUrl = typeof rec.relayUrl === 'string' ? rec.relayUrl.trim() : '';
  if (!relayUrl) throw new Error('Sovereign voice endpoint missing');

  const resolvedConversationId =
    typeof rec.conversationId === 'string' && rec.conversationId.trim()
      ? rec.conversationId.trim()
      : conversationId;

  const voiceModel =
    typeof rec.voiceModel === 'string' && rec.voiceModel.trim()
      ? rec.voiceModel.trim()
      : 'phil-aws-voice-relay';

  const maxSessionSeconds =
    typeof rec.maxSessionSeconds === 'number' && Number.isFinite(rec.maxSessionSeconds)
      ? rec.maxSessionSeconds
      : null;

  const monthlyMinutes =
    typeof rec.monthlyMinutes === 'number' && Number.isFinite(rec.monthlyMinutes)
      ? rec.monthlyMinutes
      : null;

  const expiresAt = typeof rec.expiresAt === 'string' ? rec.expiresAt : '';

  return {
    pass,
    relayUrl,
    conversationId: resolvedConversationId,
    accessToken,
    voiceModel,
    maxSessionSeconds,
    monthlyMinutes,
    expiresAt,
  };
}

export function intelligenceApiVoiceMethods() {
  return {
    philVoiceHealth: () => api.invoke('phil-voice-token', { action: 'health' }),

    philVoiceMint: (params: {
      nonprofitId: string;
      conversationId?: string;
      memoryQueryHint?: string;
    }) =>
      api.invoke('phil-voice-token', {
        action: 'mint',
        nonprofitId: params.nonprofitId,
        ...(params.conversationId !== undefined ? { conversationId: params.conversationId } : {}),
        memoryQueryHint: params.memoryQueryHint,
      }),

    philVoiceMemoryAppend: (params: { summary: string }) =>
      api.invoke('phil-voice-token', {
        action: 'voiceMemoryAppend',
        summary: params.summary,
      }),
  };
}
