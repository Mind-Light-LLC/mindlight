/**
 * One OAuth redirect origin for every provider Mind Light brokers.
 *
 * www, apex, and aws used to each invent a redirect URI. A session on one host
 * then came back on another, or Google rejected the URI because that exact
 * string was not registered. Production always uses the canonical origin.
 * Loopback origins on the allowlist stay themselves so local consent can return.
 * Any other origin is not echoed: the redirect stays on the canonical host.
 *
 * No em dashes. No secrets.
 */

export const CANONICAL_APP_ORIGIN = 'https://mindlight.studio';

/** Origins a browser may start consent from. Production redirects still canonicalize. */
export const OAUTH_REQUEST_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'https://mindlight.studio',
  'https://www.mindlight.studio',
  'https://aws.mindlight.studio',
] as const;

const LOOPBACK_ORIGINS = new Set<string>([
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
]);

export function normalizeAppOrigin(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\/$/, '');
}

/**
 * The origin that belongs in a provider redirect URI.
 * Loopback allowlist entries pass through. Everything else is the canonical host.
 */
export function resolveOAuthOrigin(requestOrigin?: string | null): string {
  const normalized = normalizeAppOrigin(requestOrigin);
  if (LOOPBACK_ORIGINS.has(normalized)) return normalized;
  return CANONICAL_APP_ORIGIN;
}

/** `https://mindlight.studio/auth/<provider>/callback`, or the loopback twin. */
export function oauthCallbackUri(provider: string, requestOrigin?: string | null): string {
  const slug = provider.trim().toLowerCase();
  if (!/^[a-z0-9]+$/.test(slug)) {
    throw new Error('OAuth provider slug is not allowed');
  }
  return `${resolveOAuthOrigin(requestOrigin)}/auth/${slug}/callback`;
}

/**
 * Stripe Connect account-link return. The path is always the settings tab on
 * the resolved origin, never the caller's current page.
 */
export function stripeConnectReturnUrl(requestUrl?: string | null): string {
  let origin: string | null = null;
  if (typeof requestUrl === 'string' && requestUrl.trim()) {
    try {
      origin = new URL(requestUrl.trim()).origin;
    } catch {
      origin = null;
    }
  }
  return `${resolveOAuthOrigin(origin)}/dashboard?tab=settings`;
}
