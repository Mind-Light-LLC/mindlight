import { beforeEach, describe, expect, it, vi } from 'vitest';

const streamMock = vi.hoisted(() => vi.fn());

vi.mock('../../../api/domains/intelligence/philChatNdjsonStream', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../api/domains/intelligence/philChatNdjsonStream')
  >()),
  fetchPhilChatNdjsonStream: streamMock,
}));

vi.mock('../../../api', () => ({
  intelligenceApi: { philChat: vi.fn() },
}));

const fetchSavedTurn = vi.hoisted(() => vi.fn());
vi.mock('../../../api/domains/philTranscripts', () => ({
  philTranscriptsApi: { fetchSavedTurn },
}));

import { PhilStreamError } from '../../../api/domains/intelligence/philChatNdjsonStream';
import { readServedModel, requestPhilStreamShapedForClient } from './assistantSession';
import type { PhilEnvelope } from '@/types/philEnvelope';

const ENVELOPE = {
  version: 'PhilV3Envelope',
  status: 'completed',
  skill: null,
  message: { text: 'Saved answer: the gala is April 12.', evidence: { citations: [] } },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: { runId: null, sessionId: null, channel: 'web', modelId: 'phil-31b-lam-ops' },
};

describe('requestPhilStreamShapedForClient', () => {
  beforeEach(() => {
    streamMock.mockReset();
    streamMock.mockResolvedValue(null);
  });

  it('hands every stream handler, provisional text included, to the NDJSON reader', async () => {
    const onProgressFrame = vi.fn();
    const onModelDelta = vi.fn();
    const onProvisionalDelta = vi.fn();
    const abortSignal = new AbortController().signal;

    await requestPhilStreamShapedForClient({
      nonprofitId: 'np-1',
      prompt: 'How are donations trending?',
      abortSignal,
      streamHandlers: { onProgressFrame, onModelDelta, onProvisionalDelta },
    });

    expect(streamMock).toHaveBeenCalledTimes(1);
    const [params, options] = streamMock.mock.calls[0];
    expect(params).toMatchObject({ nonprofitId: 'np-1', prompt: 'How are donations trending?' });
    expect(options.abortSignal).toBe(abortSignal);
    expect(options.onProgressFrame).toBe(onProgressFrame);
    expect(options.onModelDelta).toBe(onModelDelta);
    expect(options.onProvisionalDelta).toBe(onProvisionalDelta);
  });

  it('passes no handlers when the caller streams without any', async () => {
    await requestPhilStreamShapedForClient({ nonprofitId: 'np-1', prompt: 'Hello' });

    const [, options] = streamMock.mock.calls[0];
    expect(options.onProgressFrame).toBeUndefined();
    expect(options.onModelDelta).toBeUndefined();
    expect(options.onProvisionalDelta).toBeUndefined();
  });
});

describe('requestPhilStreamShapedForClient: turn key, status and recovery', () => {
  beforeEach(() => {
    streamMock.mockReset();
    fetchSavedTurn.mockReset();
  });

  it('sends a generated key when the caller has none, and reports it', async () => {
    streamMock.mockResolvedValue(ENVELOPE);
    const out = await requestPhilStreamShapedForClient({ nonprofitId: 'np-1', prompt: 'Hi' });
    const [params] = streamMock.mock.calls[0];
    expect(typeof params.clientDebugId).toBe('string');
    expect(params.clientDebugId.length).toBeGreaterThan(0);
    expect(params.clientDebugId.length).toBeLessThanOrEqual(36);
    expect(params.resend).toBeUndefined();
    expect(out.turnDelivery).toMatchObject({
      turnKey: params.clientDebugId,
      recovered: false,
      resent: false,
      servedModel: 'phil-31b-lam-ops',
      answeredByBackup: false,
    });
  });

  it('a user retry reuses the same key and marks the resend', async () => {
    streamMock.mockResolvedValue(ENVELOPE);
    await requestPhilStreamShapedForClient({
      nonprofitId: 'np-1',
      prompt: 'Hi',
      clientDebugId: 'key-7',
      resend: true,
    });
    const [params] = streamMock.mock.calls[0];
    expect(params).toMatchObject({ clientDebugId: 'key-7', resend: true });
    expect(streamMock).toHaveBeenCalledTimes(1);
  });

  it('relays status frames to onTurnStatus', async () => {
    streamMock.mockImplementation(async (_params, options) => {
      options.onStatusFrame({
        v: 1,
        type: 'status',
        payload: { reason: 'starting_up', elapsedMs: 300 },
      });
      options.onStatusFrame({
        v: 1,
        type: 'status',
        payload: { reason: 'still_working', elapsedMs: 10_000 },
      });
      return ENVELOPE;
    });
    const onTurnStatus = vi.fn();
    await requestPhilStreamShapedForClient({
      nonprofitId: 'np-1',
      prompt: 'Hi',
      streamHandlers: { onTurnStatus },
    });
    expect(onTurnStatus.mock.calls.map(([s]) => s)).toEqual([
      { reason: 'starting_up', elapsedMs: 300 },
      { reason: 'still_working', elapsedMs: 10_000 },
    ]);
  });

  it('shows the saved answer after a mid-stream drop, without posting the turn again', async () => {
    streamMock.mockImplementation(async (_params, options) => {
      options.onAccepted();
      options.onTurnKey('key-9');
      throw new PhilStreamError('lost', 'STREAM_DROPPED', null, 'dropped');
    });
    fetchSavedTurn.mockResolvedValue({
      data: { found: true, turnId: 't1', savedAt: '2026-11-29T18:00:00Z', envelope: ENVELOPE },
      error: null,
    });
    const onTurnStatus = vi.fn();
    const out = await requestPhilStreamShapedForClient({
      nonprofitId: 'np-1',
      prompt: 'When is the gala?',
      clientDebugId: 'key-9',
      streamHandlers: { onTurnStatus },
    });
    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(fetchSavedTurn).toHaveBeenCalledWith({ nonprofitId: 'np-1', turnKey: 'key-9' });
    expect(out.turnDelivery).toMatchObject({ recovered: true, resent: false, turnKey: 'key-9' });
    expect(JSON.stringify(out)).toContain('Saved answer: the gala is April 12.');
    expect(onTurnStatus).toHaveBeenCalledWith(expect.objectContaining({ reason: 'recovering' }));
  });

  it('fails honestly when nothing was saved and the turn ran and errored', async () => {
    const err = new PhilStreamError('boom', 'X', 500, 'frame');
    streamMock.mockImplementation(async (_params, options) => {
      options.onAccepted();
      throw err;
    });
    fetchSavedTurn.mockResolvedValue({ data: { found: false }, error: null });
    await expect(
      requestPhilStreamShapedForClient({ nonprofitId: 'np-1', prompt: 'Hi', clientDebugId: 'k' }),
    ).rejects.toBe(err);
    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(fetchSavedTurn).toHaveBeenCalledTimes(1);
  });
});

describe('readServedModel', () => {
  const withMeta = (meta: Record<string, unknown>) =>
    ({ ...ENVELOPE, meta }) as unknown as PhilEnvelope;

  it('reports the requested model and no backup when the server says nothing more', () => {
    expect(readServedModel(withMeta({ modelId: 'phil-31b-lam-ops' }))).toEqual({
      servedModel: 'phil-31b-lam-ops',
      answeredByBackup: false,
    });
    expect(readServedModel(null)).toEqual({ servedModel: null, answeredByBackup: false });
  });

  it('passes through a served model and the cold-wake backup flag when the server sends them', () => {
    expect(
      readServedModel(
        withMeta({
          modelId: 'phil-31b-lam-ops',
          servedModel: 'us.anthropic.claude-sonnet-4-5',
          backend: 'cold_wake_fallback',
        }),
      ),
    ).toEqual({ servedModel: 'us.anthropic.claude-sonnet-4-5', answeredByBackup: true });
  });
});
