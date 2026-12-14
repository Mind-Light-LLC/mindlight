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

import { fetchPhilChatNdjsonStream, PhilStreamError } from './philChatNdjsonStream';
import type { PhilNdjsonProgressFrame } from './philNdjsonFrames';

/** Build a streaming Response from NDJSON lines, optionally split across reads. */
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
  message: { text: 'final answer', evidence: { citations: [] } },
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

describe('fetchPhilChatNdjsonStream', () => {
  it('renders model_delta deltas in order, then returns the terminal result envelope', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'Hel' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'lo' } })}\n`,
      `${RESULT_LINE}\n`,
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

    expect(deltas).toEqual(['Hel', 'lo']);
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('completes from the result frame when NO model_delta arrives (today reality)', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'plan_v1', payload: { steps: 1 } })}\n`,
      `${JSON.stringify({ v: 1, type: 'step_v1', payload: { index: 0 } })}\n`,
      `${JSON.stringify({ v: 1, type: 'tool_start', correlationId: 'c', payload: { tool: 'x' } })}\n`,
      `${JSON.stringify({ v: 1, type: 'tool_end', correlationId: 'c', payload: { tool: 'x' } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    const deltas: string[] = [];
    const frames: PhilNdjsonProgressFrame[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onModelDelta: (d) => deltas.push(d), onProgressFrame: (f) => frames.push(f) },
    );

    expect(deltas).toEqual([]);
    expect(frames.map((f) => f.type)).toEqual(['plan_v1', 'step_v1', 'tool_start', 'tool_end']);
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('reassembles a model_delta line split across read boundaries', async () => {
    const full = `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'split' } })}\n${RESULT_LINE}\n`;
    const cut = Math.floor(full.length / 2);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse([full.slice(0, cut), full.slice(cut)])),
    );
    const deltas: string[] = [];
    await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      {
        onModelDelta: (d) => deltas.push(d),
      },
    );
    expect(deltas).toEqual(['split']);
  });

  it('skips a malformed NDJSON line and still finalizes on result', async () => {
    const lines = [
      'this is not json\n',
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'ok' } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );
    const deltas: string[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      {
        onModelDelta: (d) => deltas.push(d),
      },
    );
    expect(deltas).toEqual(['ok']);
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('throws on a terminal error frame', async () => {
    const lines = [
      `${JSON.stringify({
        type: 'error',
        message: 'boom',
        code: 'RATE_LIMIT_EXCEEDED',
        httpStatus: 429,
      })}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );
    const request = fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    await expect(request).rejects.toMatchObject({
      name: 'PhilV3StreamError',
      message: 'boom',
      code: 'RATE_LIMIT_EXCEEDED',
      httpStatus: 429,
    });
  });

  it('preserves structured errors from a non-streaming HTTP failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );

    const request = fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    await expect(request).rejects.toBeInstanceOf(PhilStreamError);
    await expect(request).rejects.toMatchObject({ code: 'UNAUTHORIZED', httpStatus: 401 });
  });

  it('sends action "chat" and stream true in the request body (Edge router contract)', async () => {
    // Regression guard: the deployed phil function is action-routed (createDomainRouter).
    // Without action:'chat' the router rejects every turn with "Missing 'action'
    // field" before the chat handler runs, so the dashboard chat window silently
    // fails. This asserts the outgoing body carries the action the router requires.
    let sentUrl = '';
    let sentBody: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        sentUrl = url;
        sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return ndjsonResponse([`${RESULT_LINE}\n`]);
      }),
    );
    await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    expect(sentUrl).toContain('/functions/v1/phil');
    const retiredPath = '/functions/v1/phil-' + 'v3';
    expect(sentUrl).not.toContain(retiredPath);
    expect(sentBody.action).toBe('chat');
    expect(sentBody.stream).toBe(true);
    expect(sentBody.nonprofitId).toBe('np');
    expect(sentBody.prompt).toBe('hi');
    expect(typeof sentBody.clientTimezone).toBe('string');
    expect((sentBody.clientTimezone as string).length).toBeGreaterThan(0);
  });

  it('includes resolved clientTimezone on outgoing Phil chat requests and honors explicit override', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return ndjsonResponse([`${RESULT_LINE}\n`]);
      }),
    );

    const resolvedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hey phil' }, {});
    await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hey phil', clientTimezone: 'America/Los_Angeles' },
      {},
    );

    expect(bodies[0]?.clientTimezone).toBe(resolvedTz);
    expect(bodies[1]?.clientTimezone).toBe('America/Los_Angeles');
  });

  it('forwards pageContext when set and omits the key entirely when absent', async () => {
    // The dock's hosting window rides the body as `pageContext`; a turn without
    // one must not even carry the key, so an un-hosted turn is byte-unchanged.
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return ndjsonResponse([`${RESULT_LINE}\n`]);
      }),
    );
    await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi', pageContext: 'grants', pageEntityId: '1f2e3d' },
      {},
    );
    await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    expect(bodies[0]?.pageContext).toBe('grants');
    expect(bodies[0]?.pageEntityId).toBe('1f2e3d');
    expect('pageContext' in (bodies[1] ?? {})).toBe(false);
    expect('pageEntityId' in (bodies[1] ?? {})).toBe(false);
  });

  it('relays phase_v1 / eval_v1 activity frames with their payload intact, and drops unknown types', async () => {
    const phase = {
      v: 1,
      type: 'phase_v1',
      correlationId: 'c-1',
      payload: { seq: 1, phase: 'reading', label: 'Reading your Donors', surface: 'Donors' },
    };
    const evalFrame = {
      v: 1,
      type: 'eval_v1',
      correlationId: 'c-1',
      payload: {
        seq: 2,
        action: 'grant_draft',
        status: 'ready_for_review',
        summary: 'Checked against your records and ready for your review. Nothing has been sent.',
        reasons: [],
      },
    };
    const lines = [
      `${JSON.stringify(phase)}\n`,
      `${JSON.stringify({ v: 1, type: 'future_frame_v9', payload: { anything: true } })}\n`,
      `${JSON.stringify(evalFrame)}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );

    const frames: PhilNdjsonProgressFrame[] = [];
    const envelope = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onProgressFrame: (f) => frames.push(f) },
    );

    expect(frames).toEqual([
      { type: 'phase_v1', correlationId: 'c-1', payload: phase.payload },
      { type: 'eval_v1', correlationId: 'c-1', payload: evalFrame.payload },
    ]);
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('does not throw when onModelDelta is absent (additivity proof)', async () => {
    const lines = [
      `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'ignored' } })}\n`,
      `${RESULT_LINE}\n`,
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse(lines)),
    );
    const envelope = await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, {});
    expect(envelope).toEqual(RESULT_ENVELOPE);
  });

  it('cancels the reader and throws PhilStreamError when the stream stalls past chunkIdleTimeoutMs', async () => {
    const enc = new TextEncoder();
    let cancelled = false;
    const stalledBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          enc.encode(
            `${JSON.stringify({ v: 1, type: 'model_delta', payload: { delta: 'partial' } })}\n`,
          ),
        );
        // Never closes and never enqueues another chunk.
      },
      cancel() {
        cancelled = true;
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(stalledBody, {
            status: 200,
            headers: { 'content-type': 'application/x-ndjson' },
          }),
      ),
    );

    const deltas: string[] = [];
    await expect(
      fetchPhilChatNdjsonStream(
        { nonprofitId: 'np', prompt: 'hi' },
        {
          chunkIdleTimeoutMs: 30,
          onModelDelta: (d) => deltas.push(d),
        },
      ),
    ).rejects.toMatchObject({
      name: 'PhilV3StreamError',
      code: 'STREAM_IDLE_TIMEOUT',
    });

    expect(deltas).toEqual(['partial']);
    expect(cancelled).toBe(true);
  });
});
