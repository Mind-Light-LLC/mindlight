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

import {
  DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS,
  fetchPhilChatNdjsonStream,
} from './philChatNdjsonStream';
import { isPhilKeepaliveFrame } from './philNdjsonFrames';

const RESULT_ENVELOPE = {
  version: 'PhilV3Envelope',
  status: 'completed',
  message: { text: 'slow answer', evidence: { citations: [] } },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: { runId: 'run-slow' },
};
const KEEPALIVE_LINE = `${JSON.stringify({ v: 1, type: 'keepalive', correlationId: 'c-1' })}\n`;
const RESULT_LINE = `${JSON.stringify({ v: 1, type: 'result', payload: RESULT_ENVELOPE })}\n`;

/** A stream the test feeds by hand, so time between chunks is under fake-timer control. */
function controlledBody(): {
  body: ReadableStream<Uint8Array>;
  send: (text: string) => void;
  end: () => void;
  cancelled: () => boolean;
} {
  const enc = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let wasCancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      wasCancelled = true;
    },
  });
  return {
    body,
    send: (text) => controller?.enqueue(enc.encode(text)),
    end: () => controller?.close(),
    cancelled: () => wasCancelled,
  };
}

function stubFetch(body: ReadableStream<Uint8Array>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }),
    ),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchPhilChatNdjsonStream keep-alive', () => {
  it('keeps the 45 s idle limit unchanged', () => {
    expect(DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS).toBe(45_000);
  });

  it('counts keep-alive frames as activity, so a 2 minute answer still arrives', async () => {
    const feed = controlledBody();
    stubFetch(feed.body);
    const sinks = {
      onProgressFrame: vi.fn(),
      onModelDelta: vi.fn(),
      onBlockFrame: vi.fn(),
      onProvisionalDelta: vi.fn(),
    };
    let settled = false;
    const pending = fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'slow' }, sinks);
    void pending.then(
      () => (settled = true),
      () => (settled = true),
    );

    // Eight keep-alives, 15 s apart: 120 s in all, far past the 45 s limit.
    for (let i = 0; i < 8; i += 1) {
      await vi.advanceTimersByTimeAsync(15_000);
      feed.send(KEEPALIVE_LINE);
    }
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(false);

    feed.send(RESULT_LINE);
    feed.end();
    await expect(pending).resolves.toEqual(RESULT_ENVELOPE);
    expect(feed.cancelled()).toBe(false);
    // Dropped: a keep-alive never reaches a render or transcript sink.
    expect(sinks.onProgressFrame).not.toHaveBeenCalled();
    expect(sinks.onModelDelta).not.toHaveBeenCalled();
    expect(sinks.onBlockFrame).not.toHaveBeenCalled();
    expect(sinks.onProvisionalDelta).not.toHaveBeenCalled();
  });

  it('still times out after 45 s of true silence following a keep-alive', async () => {
    const feed = controlledBody();
    stubFetch(feed.body);
    const pending = fetchPhilChatNdjsonStream({ nonprofitId: 'np', prompt: 'stalled' });
    let rejection: unknown = null;
    pending.catch((err: unknown) => {
      rejection = err;
    });

    await vi.advanceTimersByTimeAsync(15_000);
    feed.send(KEEPALIVE_LINE);
    await vi.advanceTimersByTimeAsync(44_999);
    expect(rejection).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(rejection).toMatchObject({ name: 'PhilV3StreamError', code: 'STREAM_IDLE_TIMEOUT' });
    expect(feed.cancelled()).toBe(true);
  });

  it('narrows only well-formed keep-alive records', () => {
    expect(isPhilKeepaliveFrame({ v: 1, type: 'keepalive' })).toBe(true);
    expect(isPhilKeepaliveFrame({ v: 1, type: 'keepalive', correlationId: 'c' })).toBe(true);
    expect(isPhilKeepaliveFrame({ v: 1, type: 'model_delta' })).toBe(false);
    expect(isPhilKeepaliveFrame(null)).toBe(false);
    expect(isPhilKeepaliveFrame(['keepalive'])).toBe(false);
  });
});
