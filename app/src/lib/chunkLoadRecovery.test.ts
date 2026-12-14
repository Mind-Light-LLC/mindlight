import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@lib/monitoringFailedCalls', () => ({
  getMonitoringRelease: vi.fn(() => 'release-a'),
}));

import { getMonitoringRelease } from '@lib/monitoringFailedCalls';
import {
  chunkReloadScope,
  claimAutomaticChunkReload,
  installVitePreloadRecovery,
  isChunkLoadError,
} from '@lib/chunkLoadRecovery';

const missingChunk = new TypeError('Failed to fetch dynamically imported module: /assets/old.js');

describe('chunk load recovery', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(getMonitoringRelease).mockReturnValue('release-a');
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    'Failed to fetch dynamically imported module: /assets/grants.js',
    'Importing a module script failed.',
    'error loading dynamically imported module: /assets/grants.js',
    'Loading chunk 42 failed.',
    'Loading CSS chunk 42 failed.',
    'Unable to preload CSS for /assets/grants.css',
  ])('recognizes a browser asset-loading failure: %s', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });

  it.each([
    null,
    undefined,
    new TypeError('Failed to fetch'),
    new Error('Cannot read properties of null'),
    { message: 1 },
  ])('does not reload for an unrelated failure: %s', (error) =>
    expect(isChunkLoadError(error)).toBe(false),
  );

  it('gives each published entry script its own automatic reload', () => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/assets/index-OldBuild11.js';
    document.head.appendChild(script);
    try {
      expect(chunkReloadScope()).toContain('/assets/index-OldBuild11.js');
      expect(claimAutomaticChunkReload(missingChunk)).toBe(true);
      expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
      script.src = '/assets/index-NewBuild99.js';
      expect(chunkReloadScope()).toContain('/assets/index-NewBuild99.js');
      expect(claimAutomaticChunkReload(missingChunk)).toBe(true);
      expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    } finally {
      script.remove();
    }
  });

  it('allows one automatic attempt per release without deleting other session data', () => {
    sessionStorage.setItem('unfinished-form', 'retained');
    expect(claimAutomaticChunkReload(missingChunk)).toBe(true);
    expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    expect(claimAutomaticChunkReload(new Error('An unrelated render error'))).toBe(false);
    expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    vi.mocked(getMonitoringRelease).mockReturnValue('release-b');
    expect(claimAutomaticChunkReload(missingChunk)).toBe(true);
    expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    vi.mocked(getMonitoringRelease).mockReturnValue('release-a');
    expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    expect(sessionStorage.getItem('unfinished-form')).toBe('retained');
  });

  it.each(['getItem', 'setItem'] as const)(
    'keeps manual recovery when storage %s is blocked',
    (method) => {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('Storage blocked');
      });
      expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
      expect(claimAutomaticChunkReload(missingChunk)).toBe(false);
    },
  );

  it('reloads once per release on vite:preloadError and prevents default', () => {
    const reload = vi.fn();
    const uninstall = installVitePreloadRecovery(reload);
    try {
      const first = new Event('vite:preloadError', { cancelable: true });
      Object.assign(first, { payload: new TypeError('Load failed') });
      window.dispatchEvent(first);
      expect(first.defaultPrevented).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);

      const second = new Event('vite:preloadError', { cancelable: true });
      Object.assign(second, { payload: new TypeError('Load failed') });
      window.dispatchEvent(second);
      expect(second.defaultPrevented).toBe(false);
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      uninstall();
    }
  });
});
