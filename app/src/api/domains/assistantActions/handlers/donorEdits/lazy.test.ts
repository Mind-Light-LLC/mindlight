import { describe, expect, it, vi } from 'vitest';
import { GIFT_HOUSEHOLD_TOOL_NAMES, PLEDGE_STEWARDSHIP_TOOL_NAMES, lazyHandlers } from './lazy';

/**
 * The lazy wrapper keeps the donor edit handler code out of eager api.js: it
 * loads the real map only when a handler is first called, then delegates.
 */
describe('lazyHandlers', () => {
  it('does not load anything until a handler is called, then delegates', async () => {
    const real = vi.fn(async () => ({ success: true, data: { id: 'x' }, message: 'ok' }));
    const load = vi.fn(async () => ({ a: real }));
    const handlers = lazyHandlers(['a'], load);
    expect(load).not.toHaveBeenCalled();
    const out = await handlers.a({ k: 1 }, 'np-1');
    expect(load).toHaveBeenCalledTimes(1);
    expect(real).toHaveBeenCalledWith({ k: 1 }, 'np-1');
    expect(out.message).toBe('ok');
  });

  it('refuses a name the loaded module lacks', async () => {
    const handlers = lazyHandlers(['missing'], async () => ({}));
    const out = await handlers.missing({}, 'np-1');
    expect(out.success).toBe(false);
  });

  it('names thirteen distinct donor tools across the two modules', () => {
    const all = [...GIFT_HOUSEHOLD_TOOL_NAMES, ...PLEDGE_STEWARDSHIP_TOOL_NAMES];
    expect(new Set(all).size).toBe(13);
  });
});
