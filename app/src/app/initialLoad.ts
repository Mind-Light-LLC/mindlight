/* eslint-disable no-restricted-syntax -- Initial-load orchestration uses idle dynamic prefetches. */
type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
};

const CRITICAL_IMAGE_PRELOADS = ['/images/mind-light-mark-white.png'];
const CRITICAL_PRECONNECTS = ['https://api.mapbox.com'];

function upsertLink(rel: string, href: string, attrs: Record<string, string> = {}) {
  const existing = document.head.querySelector<HTMLLinkElement>(
    `link[rel="${rel}"][href="${href}"]`,
  );
  if (existing) return;

  const link = document.createElement('link');
  link.rel = rel;
  link.href = href;
  Object.entries(attrs).forEach(([key, value]) => link.setAttribute(key, value));
  document.head.appendChild(link);
}

function scheduleIdleWork(callback: () => void, timeout = 1500) {
  const idleWindow = window as IdleWindow;
  if (typeof idleWindow.requestIdleCallback === 'function') {
    idleWindow.requestIdleCallback(callback, { timeout });
    return;
  }
  window.setTimeout(callback, Math.min(timeout, 500));
}

function prefetchLikelyNextRoutes(pathname: string) {
  if (pathname !== '/') return;

  void import('@features/marketing/Pricing');
}

export function primeInitialLoadSequence(pathname = window.location.pathname) {
  CRITICAL_PRECONNECTS.forEach((href) => {
    upsertLink('preconnect', href, { crossorigin: '' });
  });

  CRITICAL_IMAGE_PRELOADS.forEach((href) => {
    upsertLink('preload', href, { as: 'image', fetchpriority: 'high' });
  });

  scheduleIdleWork(() => prefetchLikelyNextRoutes(pathname));
}
