import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// `@api/client` is imported by the reader for the auth session. Mock it minimally.
vi.mock('@api/client', () => ({
  default: {
    supabase: {
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { access_token: 'tkn' } } })),
      },
    },
  },
}));

import { fetchPhilChatNdjsonStream } from './philChatNdjsonStream';

function ndjsonResponse(lines: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(enc.encode(line));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
}

const ENVELOPE = {
  version: 'PhilV3Envelope',
  status: 'completed',
  message: { text: 'Review attendance first.', evidence: { citations: [] } },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: { runId: 'run-1' },
};

function frame(delta: string, reset: boolean): string {
  return `${JSON.stringify({ v: 1, type: 'model_provisional', payload: { delta, reset } })}\n`;
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('fetchPhilChatNdjsonStream provisional frames', () => {
  it('routes model_provisional frames in order, then returns the authoritative result', async () => {
    const lines = [
      frame('Let me look.', false),
      frame('', true),
      frame('Your top donor gave $50,000.', false),
      frame(' Review attendance first.', false),
      `${JSON.stringify({ type: 'result', payload: ENVELOPE })}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );
    const seen: { delta: string; reset: boolean }[] = [];
    const deltas: string[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      {
        onProvisionalDelta: (delta, reset) => seen.push({ delta, reset }),
        onModelDelta: (d) => deltas.push(d),
      },
    );
    expect(seen).toEqual([
      { delta: 'Let me look.', reset: false },
      { delta: '', reset: true },
      { delta: 'Your top donor gave $50,000.', reset: false },
      { delta: ' Review attendance first.', reset: false },
    ]);
    expect(deltas).toEqual([]);
    expect(envelope).toEqual(ENVELOPE);
    expect(JSON.stringify(envelope)).not.toContain('$50,000');
  });

  it('drops provisional frames when no sink is passed (older callers)', async () => {
    const lines = [
      frame('Draft.', false),
      `${JSON.stringify({ type: 'result', payload: ENVELOPE })}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );
    const deltas: string[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onModelDelta: (d) => deltas.push(d) },
    );
    expect(deltas).toEqual([]);
    expect(envelope).toEqual(ENVELOPE);
  });
});
