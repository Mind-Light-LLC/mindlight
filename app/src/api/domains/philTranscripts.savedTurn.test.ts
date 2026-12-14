/**
 * `fetchSavedTurn`: the request it makes and how it reads the answer. Proves
 * the shape only; who may read which row is decided by the Edge `turn_result`
 * action and pinned by `supabase/functions/tests/phil-turn-result.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@api/client', () => ({ default: { invoke } }));

import { philTranscriptsApi, SAVED_TURN_LOOKUP_TIMEOUT_MS } from './philTranscripts';

beforeEach(() => invoke.mockReset());

describe('philTranscriptsApi.fetchSavedTurn', () => {
  it('asks the phil turn_result action for one key, with a bounded wait', async () => {
    invoke.mockResolvedValue({ data: { found: false }, error: null });
    const out = await philTranscriptsApi.fetchSavedTurn({ nonprofitId: 'np-1', turnKey: 'k-1' });
    expect(invoke).toHaveBeenCalledWith(
      'phil',
      { action: 'turn_result', nonprofitId: 'np-1', turnKey: 'k-1' },
      { timeoutMs: SAVED_TURN_LOOKUP_TIMEOUT_MS },
    );
    expect(out).toEqual({ data: { found: false }, error: null });
  });

  it('returns the saved envelope when found', async () => {
    const envelope = { version: 'PhilEnvelope', status: 'completed', message: { text: 'hi' } };
    invoke.mockResolvedValue({
      data: { found: true, turnId: 't', savedAt: '2026-11-29T18:00:00Z', envelope },
      error: null,
    });
    const out = await philTranscriptsApi.fetchSavedTurn({ nonprofitId: 'np', turnKey: 'k' });
    expect(out.data).toEqual({
      found: true,
      turnId: 't',
      savedAt: '2026-11-29T18:00:00Z',
      envelope,
    });
  });

  it('reports a transport error or an odd body as an error, never as found', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error('timeout') });
    expect(
      (await philTranscriptsApi.fetchSavedTurn({ nonprofitId: 'np', turnKey: 'k' })).error,
    ).toBeInstanceOf(Error);
    invoke.mockResolvedValueOnce({ data: { found: true }, error: null });
    const odd = await philTranscriptsApi.fetchSavedTurn({ nonprofitId: 'np', turnKey: 'k' });
    expect(odd.data).toBeNull();
    expect(odd.error).toBeInstanceOf(Error);
  });

  it('makes no call without an org or a key', async () => {
    const out = await philTranscriptsApi.fetchSavedTurn({ nonprofitId: '', turnKey: 'k' });
    expect(out.data).toEqual({ found: false });
    expect(invoke).not.toHaveBeenCalled();
  });
});
