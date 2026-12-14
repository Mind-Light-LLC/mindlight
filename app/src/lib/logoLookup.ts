/**
 * Resolve a business or nonprofit to a logo image URL.
 *
 * WHY THIS EXISTS, AND WHY IT IS URGENT. Every logo in this product resolved
 * through `logo.clearbit.com`, and that host **no longer exists**. Probed
 * 2026-08-11: DNS returns no answer, curl fails with "Could not resolve host",
 * so the URL is not a 404 that a fallback can detect, it is a dead name that
 * fails at connect time. HubSpot retired the free Clearbit Logo API after
 * acquiring Clearbit.
 *
 * That value is not only in code. It is baked into stored rows
 * (`curatedHomepageNonprofits.rows.json`, `homepageHeroGlobalNonprofits.rows.json`,
 * and any `logo_url` Scout wrote to the database while Clearbit still
 * answered), which is why {@link normalizeStoredLogoUrl} exists: it rewrites a
 * dead Clearbit URL at read time, so stored data heals without a backfill.
 *
 * PROVIDERS, MEASURED RATHER THAN RECALLED. All probed live on 2026-08-11
 * against `stripe.com`:
 *
 * | Provider                       | Result                          | Key    |
 * | ------------------------------ | ------------------------------- | ------ |
 * | `logo.clearbit.com`            | DNS failure, host gone          | n/a    |
 * | `t3.gstatic.com/faviconV2`     | 200, `image/png`, 1.5KB         | none   |
 * | `icons.duckduckgo.com/ip3`     | 200, `image/x-icon`, 15KB       | none   |
 * | `unavatar.io`                  | 200, `image/x-icon`, 15KB       | none   |
 * | `img.logo.dev`                 | 401, needs a publishable token  | free   |
 * | `cdn.brandfetch.io`            | 200 but `text/html`, not a logo | needed |
 *
 * So the default chain is keyless and works today with no setup. Favicons are
 * a compromise: they are the site's icon, not its wordmark, and they cap out
 * around 256px. `img.logo.dev` returns real logos and its token is a
 * PUBLISHABLE key designed to ship in a client bundle (the same class as a
 * Stripe `pk_`), which is why reading it from a `VITE_` variable does not
 * violate SEC-10. It stays off until somebody sets it.
 */

/** Publishable, client-safe. Absent by default; the chain works without it. */
const LOGO_DEV_TOKEN =
  typeof import.meta !== 'undefined' ? import.meta.env?.VITE_LOGODEV_TOKEN : undefined;

/** The host that no longer resolves. Anything pointing here is already broken. */
const DEAD_LOGO_HOST = 'logo.clearbit.com';

/** Reduce any URL or bare host to its registrable domain, or null. */
export function logoDomainFor(websiteUrl: string | null | undefined): string | null {
  if (!websiteUrl || typeof websiteUrl !== 'string') return null;
  const trimmed = websiteUrl.trim();
  if (!trimmed) return null;
  const domain = trimmed
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/[/?#].*$/, '')
    .toLowerCase();
  // A domain needs a dot and a label on each side of it. "localhost" and a
  // half-typed "exa" both fail here rather than producing a request nobody
  // wants to make.
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : null;
}

/** Google's favicon service. Keyless, PNG, sized. Already allowed by the CSP. */
function faviconUrl(domain: string): string {
  const target = encodeURIComponent(`https://${domain}`);
  return `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${target}&size=256`;
}

/** A real logo rather than a favicon. Only when a publishable token is set. */
function logoDevUrl(domain: string): string | null {
  if (!LOGO_DEV_TOKEN) return null;
  return `https://img.logo.dev/${domain}?token=${encodeURIComponent(LOGO_DEV_TOKEN)}&size=256&format=png`;
}

/** Last resort: initials on the brand green. Always resolves, never a 404. */
export function initialsAvatarUrl(name: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || '?')}&background=22C55E&color=fff&size=512`;
}

/**
 * Every candidate for a domain, best first. A consumer that can retry on error
 * (an `<img onError>` chain, or Scout probing each) should walk this in order;
 * a consumer that needs one value should call {@link logoUrlFor}.
 */
export function logoCandidatesFor(
  websiteUrl: string | null | undefined,
  organizationName = '',
): string[] {
  const domain = logoDomainFor(websiteUrl);
  if (!domain) return organizationName ? [initialsAvatarUrl(organizationName)] : [];

  const candidates = [logoDevUrl(domain), faviconUrl(domain)].filter(
    (value): value is string => typeof value === 'string',
  );
  if (organizationName) candidates.push(initialsAvatarUrl(organizationName));
  return candidates;
}

/** The single best logo URL for a website, or null when there is no usable domain. */
export function logoUrlFor(websiteUrl: string | null | undefined): string | null {
  const domain = logoDomainFor(websiteUrl);
  if (!domain) return null;
  return logoDevUrl(domain) ?? faviconUrl(domain);
}

/**
 * Repair a stored logo URL that points at the dead Clearbit host.
 *
 * Returns the input untouched when it is already fine, so this is safe to call
 * on every read. The domain is recovered from the Clearbit path itself
 * (`logo.clearbit.com/<domain>`), which means a stored row heals even when the
 * caller has no website to hand.
 */
export function normalizeStoredLogoUrl(
  storedUrl: string | null | undefined,
  websiteUrl?: string | null,
): string | null {
  if (!storedUrl || typeof storedUrl !== 'string') return logoUrlFor(websiteUrl);
  if (!storedUrl.includes(DEAD_LOGO_HOST)) return storedUrl;

  const fromPath = storedUrl.split(`${DEAD_LOGO_HOST}/`)[1]?.split(/[/?#]/)[0] ?? null;
  return logoUrlFor(fromPath) ?? logoUrlFor(websiteUrl);
}
