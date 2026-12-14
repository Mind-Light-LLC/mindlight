/**
 * Normalize a signup-time organization URL for storage on `nonprofits.website_url`.
 * Returns null when empty or obviously invalid.
 */
export function normalizeSignupWebsiteUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    const href = /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`;
    const u = new URL(href);
    if (u.hostname.length < 3 || !u.hostname.includes('.')) return null;
    return u.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}
