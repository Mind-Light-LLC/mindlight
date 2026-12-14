import { describe, expect, it, vi } from 'vitest';
import { raceWithTimeout } from './boundedWait';

describe('raceWithTimeout', () => {
  it('resolves with the promise when it settles inside the ceiling', async () => {
    const result = await raceWithTimeout(Promise.resolve('fast'), 1000, () => 'timed-out');
    expect(result).toBe('fast');
  });

  it('resolves with the timeout value when the promise never settles', async () => {
    vi.useFakeTimers();
    const never = new Promise<string>(() => {});
    const race = raceWithTimeout(never, 500, () => 'timed-out');
    await vi.advanceTimersByTimeAsync(501);
    await expect(race).resolves.toBe('timed-out');
    vi.useRealTimers();
  });

  it('a rejection inside the ceiling still rejects (the ceiling is not a catch)', async () => {
    await expect(
      raceWithTimeout(Promise.reject(new Error('boom')), 1000, () => 'timed-out'),
    ).rejects.toThrow('boom');
  });

  it('a non-positive ceiling means no ceiling at all', async () => {
    const result = await raceWithTimeout(Promise.resolve('value'), 0, () => 'timed-out');
    expect(result).toBe('value');
  });
});
