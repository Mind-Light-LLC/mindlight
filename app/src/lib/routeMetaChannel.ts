/**
 * The route meta side channel: what the build-time prerender reads from
 * `window.__ROUTE_META__` to write each snapshot's <head>.
 *
 * react-helmet-async resolves nesting (a page's Helmet beats the shell's), but
 * this channel had no such rule: last write won. RouteMetaProvider renders a
 * fallback record for every route before the page mounts and again on every
 * AppShell re-render, and it sits above the routes, so a page that resolves
 * asynchronously (a nonprofit profile after its data arrives) had its record
 * overwritten by "Mind Light" on the next shell render. Checked on 16 live
 * profile pages on 2026-09-13: all 16 shipped the generic title and no NGO
 * JSON-LD. `publishRouteMeta` is the rule that was missing.
 */

export interface RouteMetaRecord {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  noindex: boolean;
  schemas: Record<string, unknown>[];
  /** window.location.pathname when the record was written. */
  route: string;
  /** Published by the shell's route-level default, not by the page itself. */
  fallback: boolean;
}

export interface RouteMetaTarget {
  __ROUTE_META__?: RouteMetaRecord;
}

/**
 * Publish a record. Last write wins EXCEPT that a fallback never replaces a
 * page's own record for the same route. A fallback for a NEW route still
 * replaces the previous route's record, which keeps client-side navigation
 * correct. Returns whether the record was written.
 */
export function publishRouteMeta(
  target: RouteMetaTarget,
  next: Omit<RouteMetaRecord, 'route'>,
  route: string,
): boolean {
  const current = target.__ROUTE_META__;
  if (next.fallback && current && current.route === route && !current.fallback) return false;
  target.__ROUTE_META__ = { ...next, route };
  return true;
}
