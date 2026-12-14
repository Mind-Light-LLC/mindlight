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
import type { PhilStatusFrame } from './philNdjsonFrames';

const RESULT = {
  version: 'PhilV3Envelope',
  status: 'completed',
  message: { text: 'answer', evidence: { citations: [] } },
  meta: { runId: 'r' },
};
const line = (frame: Record<string, unknown>) => `${JSON.stringify(frame)}\n`;
const status = (reason: string, elapsedMs: number) =>
  line({ v: 1, type: 'status', correlationId: 'key-1', payload: { reason, elapsedMs } });

function bodyOf(chunks: string[], failAfter = false): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(enc.encode(chunk));
      if (failAfter) c.error(new TypeError('network connection lost'));
      else c.close();
    },
  });
}

function stubFetch(body: ReadableStream<Uint8Array>) {
  const fn = vi.fn(
    async () =>
      new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('fetchPhilChatNdjsonStream status, acceptance and failure stage', () => {
  it('routes status frames in order, never to the progress sink, and reports acceptance and the key', async () => {
    stubFetch(
      bodyOf([
        line({ v: 1, type: 'plan_v1', correlationId: 'key-1', payload: {} }),
        status('starting_up', 400),
        status('still_working', 10_000),
        status('retrying', 21_000),
        line({ v: 1, type: 'result', payload: RESULT }),
      ]),
    );
    const seen: PhilStatusFrame[] = [];
    const progress = vi.fn();
    const onAccepted = vi.fn();
    const onTurnKey = vi.fn();
    const out = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi', clientDebugId: 'key-1' },
      { onStatusFrame: (f) => seen.push(f), onProgressFrame: progress, onAccepted, onTurnKey },
    );
    expect(seen.map((f) => [f.payload.reason, f.payload.elapsedMs])).toEqual([
      ['starting_up', 400],
      ['still_working', 10_000],
      ['retrying', 21_000],
    ]);
    expect(progress.mock.calls.every(([f]) => f.type !== 'status')).toBe(true);
    expect(onAccepted).toHaveBeenCalledTimes(1);
    expect(onTurnKey).toHaveBeenCalledWith('key-1');
    expect(onTurnKey).toHaveBeenCalledTimes(1);
    expect(out.status).toBe('completed');
  });

  it('drops a malformed status frame instead of passing it on', async () => {
    stubFetch(
      bodyOf([
        line({ v: 1, type: 'status', payload: { reason: 'made_up', elapsedMs: 1 } }),
        line({ v: 1, type: 'result', payload: RESULT }),
      ]),
    );
    const onStatusFrame = vi.fn();
    await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, { onStatusFrame });
    expect(onStatusFrame).not.toHaveBeenCalled();
  });

  it('sends resend: true only when asked, with the same key', async () => {
    const fetchFn = stubFetch(bodyOf([line({ v: 1, type: 'result', payload: RESULT })]));
    await fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi', clientDebugId: 'k' });
    stubFetch(bodyOf([line({ v: 1, type: 'result', payload: RESULT })]));
    const again = vi.mocked(fetch);
    await fetchPhilChatNdjsonStream({
      nonprofitId: 'np',
      prompt: 'hi',
      clientDebugId: 'k',
      resend: true,
    });
    const first = JSON.parse(
      String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    const second = JSON.parse(
      String((again.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(first.clientDebugId).toBe('k');
    expect(first.resend).toBeUndefined();
    expect(second.clientDebugId).toBe('k');
    expect(second.resend).toBe(true);
  });

  it('a stream that breaks mid-answer fails at stage dropped, after acceptance', async () => {
    stubFetch(bodyOf([line({ v: 1, type: 'model_delta', payload: { delta: 'par' } })], true));
    const onAccepted = vi.fn();
    const err = await fetchPhilChatNdjsonStream(
      { nonprofitId: 'np', prompt: 'hi' },
      { onAccepted },
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PhilStreamError);
    expect(err).toMatchObject({ code: 'STREAM_DROPPED', stage: 'dropped' });
    expect(onAccepted).toHaveBeenCalledTimes(1);
  });

  it('a stream that ends with no result fails at stage dropped', async () => {
    stubFetch(bodyOf([status('still_working', 10_000)]));
    await expect(
      fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }),
    ).rejects.toMatchObject({ code: 'STREAM_ENDED', stage: 'dropped' });
  });

  it('a terminal error frame fails at stage frame; a refused request at stage http', async () => {
    stubFetch(bodyOf([line({ v: 1, type: 'error', message: 'boom', code: 'X' })]));
    await expect(
      fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }),
    ).rejects.toMatchObject({ stage: 'frame' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Bad gateway', { status: 503 })),
    );
    await expect(
      fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }),
    ).rejects.toMatchObject({ stage: 'http', httpStatus: 503 });
  });

  it('a request that never gets an answer fails at stage network, without acceptance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const onAccepted = vi.fn();
    await expect(
      fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'hi' }, { onAccepted }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR', stage: 'network' });
    expect(onAccepted).not.toHaveBeenCalled();
  });
});
