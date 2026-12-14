import { getMonitoringRelease } from '@lib/monitoringFailedCalls';

const RELOAD_STORAGE_KEY = 'chunk-load-reload';
const CHUNK_ERROR_MESSAGE =
  /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading (?:css )?chunk \S+ failed|unable to preload css/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('message' in error)) return false;
  return typeof error.message === 'string' && CHUNK_ERROR_MESSAGE.test(error.message);
}

/**
 * One automatic reload per published entry script.
 *
 * getMonitoringRelease() is "dev" on every production page that has no Sentry
 * release injected, so a latch on that value blocked every later workspace
 * tab for the rest of the browser session, including after a new publish.
 * The entry script name changes with each build.
 */
export function chunkReloadScope(): string {
  if (typeof document !== 'undefined') {
    const scripts = document.querySelectorAll('script[src]');
    for (const script of scripts) {
      const src = script.getAttribute('src');
      if (src && /\/assets\/index-[A-Za-z0-9_-]+\.js(?:\?|$)/.test(src)) return src;
    }
  }
  return getMonitoringRelease();
}

export function claimAutomaticChunkReload(
  error: unknown,
  options?: { forceChunkError?: boolean },
): boolean {
  const isChunkFailure = options?.forceChunkError ? true : isChunkLoadError(error);
  if (!isChunkFailure || typeof window === 'undefined') return false;
  try {
    const key = `${RELOAD_STORAGE_KEY}:${chunkReloadScope()}`;
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, 'true');
    return true;
  } catch {
    return false;
  }
}

export function reloadApplication(): void {
  window.location.reload();
}

/**
 * Listen for Vite's `vite:preloadError` event, which fires when a dynamic
 * import or CSS preload fails after a newer build replaces the live assets.
 * Attempts one automatic reload per published entry script so open tabs
 * self-heal instead of stalling on dead chunk URLs.
 */
export function installVitePreloadRecovery(reload: () => void = reloadApplication): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handlePreloadError = (event: Event) => {
    const payload = 'payload' in event ? (event as Event & { payload?: unknown }).payload : null;
    if (claimAutomaticChunkReload(payload, { forceChunkError: true })) {
      event.preventDefault();
      reload();
    }
  };
  window.addEventListener('vite:preloadError', handlePreloadError);
  return () => window.removeEventListener('vite:preloadError', handlePreloadError);
}
