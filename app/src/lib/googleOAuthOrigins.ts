/**
 * Google OAuth popup ↔ opener messaging — same-registrable-host checks.
 * Hardens postMessage against wildcard targets and www/apex mismatches.
 */

const PRODUCTION_APP_HOSTS = new Set([
  'mindlight.studio',
  'www.mindlight.studio',
  'aws.mindlight.studio',
]);

function messageHosts(hostname: string): Set<string> {
  const host = hostname.toLowerCase();
  if (PRODUCTION_APP_HOSTS.has(host)) return PRODUCTION_APP_HOSTS;
  return hostVariants(host);
}

export function hostVariants(hostname: string): Set<string> {
  const h = hostname.toLowerCase();
  const bare = h.startsWith('www.') ? h.slice(4) : h;
  const withWww = bare.startsWith('www.') ? bare : `www.${bare}`;
  return new Set([h, bare, withWww]);
}

/** True if a postMessage event.origin is the app or its www/apex sibling (same protocol). */
export function isTrustedAppMessageOrigin(messageOrigin: string, appOrigin: string): boolean {
  try {
    const m = new URL(messageOrigin);
    const a = new URL(appOrigin);
    if (m.protocol !== a.protocol) return false;
    const mHosts = messageHosts(m.hostname);
    const aHosts = messageHosts(a.hostname);
    for (const h of mHosts) {
      if (aHosts.has(h)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * OAuth state may record the opener's origin; callback URL may differ only by www/apex.
 * Only accept state-declared targets that match the callback host (same registrable variants).
 */
export function resolveGoogleOAuthPostMessageTarget(
  callbackOrigin: string,
  oauthStateParam: string | null,
): string {
  let cb: URL;
  try {
    cb = new URL(callbackOrigin);
  } catch {
    return callbackOrigin;
  }
  const allowedHosts = messageHosts(cb.hostname);
  if (oauthStateParam) {
    try {
      const raw = oauthStateParam.includes('%')
        ? decodeURIComponent(oauthStateParam)
        : oauthStateParam;
      const parsed = JSON.parse(raw) as { post_message_target_origin?: string };
      const fromState = parsed?.post_message_target_origin;
      if (typeof fromState === 'string') {
        const t = new URL(fromState);
        if (t.protocol === cb.protocol && allowedHosts.has(t.hostname.toLowerCase())) {
          return t.origin;
        }
      }
    } catch {
      /* ignore malformed state */
    }
  }
  return cb.origin;
}
