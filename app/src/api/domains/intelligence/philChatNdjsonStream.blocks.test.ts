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

import { fetchPhilChatNdjsonStream, type PhilBlockFrame } from './philChatNdjsonStream';

/** Build a streaming Response from NDJSON lines. */
function ndjsonResponse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
}

const RESULT_ENVELOPE = {
  version: 'PhilV3Envelope',
  status: 'completed',
  message: {
    text: 'final answer',
    evidence: { citations: [] },
    blocks: [{ kind: 'prose', markdown: 'final answer', citations: [] }],
  },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: { runId: 'run-1' },
};
const RESULT_LINE = JSON.stringify({ type: 'result', payload: RESULT_ENVELOPE });

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('fetchPhilChatNdjsonStream block frames (WS1)', () => {
  it('routes block_start / block_delta / block_end to onBlockFrame in order', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_delta', payload: { index: 0, delta: 'Hel' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_delta', payload: { index: 0, delta: 'lo.' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_end', payload: { index: 0 } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    const blocks: PhilBlockFrame[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onBlockFrame: (f) => blocks.push(f) },
    );

    expect(blocks.map((f) => f.type)).toEqual([
      'block_start',
      'block_delta',
      'block_delta',
      'block_end',
    ]);
    // The guard-narrowed payloads carry the right per-kind fields.
    const start = blocks[0];
    if (start.type !== 'block_start') throw new Error('expected block_start');
    expect(start.payload).toEqual({ index: 0, kind: 'prose' });
    const deltas = blocks.filter(
      (f): f is Extract<PhilBlockFrame, { type: 'block_delta' }> => f.type === 'block_delta',
    );
    expect(deltas.map((f) => f.payload.delta).join('')).toBe('Hello.');
    // The terminal envelope stays the single source of truth.
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('interleaves model_delta with block frames, firing both sinks', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'Hel' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_delta', payload: { index: 0, delta: 'Hel' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'lo' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_delta', payload: { index: 0, delta: 'lo' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_end', payload: { index: 0 } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    const deltas: string[] = [];
    const blockTypes: string[] = [];
    await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onModelDelta: (d) => deltas.push(d), onBlockFrame: (f) => blockTypes.push(f.type) },
    );

    expect(deltas).toEqual(['Hel', 'lo']);
    expect(blockTypes).toEqual(['block_start', 'block_delta', 'block_delta', 'block_end']);
  });

  it('ignores block frames and finalizes from result when onBlockFrame is absent (back-compat)', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_delta', payload: { index: 0, delta: 'dropped' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'block_end', payload: { index: 0 } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    // No onBlockFrame wired: the reader drops the frames and finalizes from result,
    // byte-identical to every existing caller today.
    const envelope = await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('does not fire onBlockFrame for a turn that emits no block frames', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'no blocks' } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    const blocks: PhilBlockFrame[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onBlockFrame: (f) => blocks.push(f) },
    );

    expect(blocks).toEqual([]);
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });
});
