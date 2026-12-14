/**
 * Guards non-matching SPA fallback routes from flashing prerendered `/` HTML
 * before React mounts.
 *
 * Production builds write the prerendered homepage (`SimpleNonprofitLanding`)
 * to `dist/index.html`, and CloudFront serves `/index.html` as `SPA_ENTRY` for
 * every non-prerendered route (`/dashboard/...`, `/login`, `/onboarding`, etc.).
 * An inline `<head>` script marks `<html data-spa-shell="...">` whenever the
 * current URL path disagrees with `<meta property="og:url">`, hiding `#root`
 * before `<body>` paints; `clearSpaShellMismatch` releases `#root` right as
 * `ReactDOM.createRoot` mounts.
 */

export const SPA_SHELL_ATTR = 'data-spa-shell';

export type SpaShellMode = 'dashboard' | 'app';

export function normalizeSpaRoutePath(pathname: string | null | undefined): string {
  const raw = (pathname ?? '').trim();
  if (!raw || raw === '/index.html') return '/';
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function isDashboardSpaRoute(pathname: string): boolean {
  const normalized = normalizeSpaRoutePath(pathname);
  return (
    normalized === '/dashboard' ||
    normalized.startsWith('/dashboard/') ||
    normalized === '/dashboard-v2' ||
    normalized.startsWith('/manage/')
  );
}

export function resolvePrerenderMismatchShell(
  locationPathname: string,
  ogUrlContent: string | null | undefined,
  origin = 'https://www.mindlight.studio',
): SpaShellMode | null {
  const loc = normalizeSpaRoutePath(locationPathname);
  let ogPath = '/';
  if (ogUrlContent && ogUrlContent.trim().length > 0) {
    try {
      ogPath = normalizeSpaRoutePath(new URL(ogUrlContent, origin).pathname);
    } catch {
      ogPath = '/';
    }
  }
  if (loc === ogPath) return null;
  return isDashboardSpaRoute(loc) ? 'dashboard' : 'app';
}

export function clearSpaShellMismatch(
  doc: Document = document,
  root: HTMLElement | null = doc.getElementById('root'),
): void {
  if (!doc.documentElement.hasAttribute(SPA_SHELL_ATTR)) return;
  root?.replaceChildren();
  doc.documentElement.removeAttribute(SPA_SHELL_ATTR);
}
