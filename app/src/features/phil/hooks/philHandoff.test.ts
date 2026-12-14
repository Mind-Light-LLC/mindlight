import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPhilHandoff, storePhilHandoff } from './philHandoff';

const HANDOFF_KEY = 'mindlight_phil_handoff';

describe('storePhilHandoff', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('writes the handoff JSON under the shared key', () => {
    storePhilHandoff({ prompt: 'show me open grants', submitImmediately: true });
    expect(JSON.parse(sessionStorage.getItem(HANDOFF_KEY) ?? 'null')).toEqual({
      prompt: 'show me open grants',
      submitImmediately: true,
    });
  });

  it('is cleared by clearPhilHandoff', () => {
    storePhilHandoff({ prompt: 'hello' });
    clearPhilHandoff();
    expect(sessionStorage.getItem(HANDOFF_KEY)).toBeNull();
  });

  it('swallows storage errors instead of throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => storePhilHandoff({ prompt: 'hello' })).not.toThrow();
  });
});
