/**
 * Cookie-consent source of truth.
 *
 * Both the consent banner (`@components/ui/CookieConsentBanner`) and the
 * monitoring layer (`@lib/monitoring`) read consent from here so there is one
 * key, one shape, and one event name. Analytics (PostHog) must stay opted out
 * until the visitor grants the `analytics` category.
 */

export const COOKIE_CONSENT_KEY = 'ml_cookie_consent';

// Bump to re-prompt every visitor after a material privacy-policy change.
export const COOKIE_CONSENT_VERSION = '2026-02-19';

// Fired on `window` whenever the visitor changes their preferences so live
// listeners (e.g. the PostHog opt-in/out bridge) can react without a reload.
export const COOKIE_CONSENT_EVENT = 'cookie-consent-updated';

export interface CookieConsent {
  hasConsented: boolean;
  essential: boolean;
  analytics: boolean;
  functional: boolean;
}

/**
 * Read the visitor's stored consent. Defaults to all-denied (analytics off)
 * when nothing is stored or the value is unreadable, so the privacy-safe
 * default is "do not track" rather than "track".
 */
export const getCookieConsent = (): CookieConsent => {
  try {
    const stored = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        hasConsented: true,
        essential: true,
        analytics: parsed.analytics ?? true,
        functional: parsed.functional ?? true,
      };
    }
  } catch {
    // Fall through to the deny-by-default result below.
  }
  return {
    hasConsented: false,
    essential: true,
    analytics: false,
    functional: false,
  };
};
