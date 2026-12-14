import { describe, expect, it, vi } from 'vitest';
import { sourceLoader } from './sourceLoader';

describe('sourceLoader', () => {
  it('loads nothing until started, then once, however often it is started', async () => {
    const load = vi.fn(() => Promise.resolve('the page'));
    const loader = sourceLoader(load);
    expect(loader.read()).toEqual({ status: 'idle' });
    expect(load).not.toHaveBeenCalled();

    loader.start();
    loader.start();
    expect(loader.read()).toEqual({ status: 'loading' });
    await vi.waitFor(() => expect(loader.read()).toEqual({ status: 'ready', value: 'the page' }));
    loader.start();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tells each listener of every change, keeps one snapshot between changes, and lets one stop', async () => {
    const loader = sourceLoader(() => Promise.resolve(7));
    const first = vi.fn();
    const second = vi.fn();
    loader.subscribe(first);
    const stop = loader.subscribe(second);
    expect(loader.read()).toBe(loader.read());

    loader.start();
    expect(first).toHaveBeenCalledTimes(1);
    stop();
    await vi.waitFor(() => expect(loader.read().status).toBe('ready'));
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
    expect(loader.read()).toBe(loader.read());
  });

  it('keeps a failure as a failure, never as empty, until it is started again', async () => {
    const offline = new Error('offline');
    const load = vi.fn().mockRejectedValueOnce(offline).mockResolvedValueOnce('the page');
    const loader = sourceLoader<string>(load);

    loader.start();
    await vi.waitFor(() => expect(loader.read()).toEqual({ status: 'failed', error: offline }));
    loader.start();
    expect(loader.read()).toEqual({ status: 'loading' });
    await vi.waitFor(() => expect(loader.read()).toEqual({ status: 'ready', value: 'the page' }));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('fails the same way when the load throws before it returns a promise', async () => {
    const broken = new Error('no entry');
    const loader = sourceLoader<string>(() => {
      throw broken;
    });
    loader.start();
    await vi.waitFor(() => expect(loader.read()).toEqual({ status: 'failed', error: broken }));
  });
});
