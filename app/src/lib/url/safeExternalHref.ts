/**
 * The one guard for a URL that somebody other than the viewer wrote: an
 * organization's website, donate page, social or document link, a citation a
 * model produced, a file link a teammate stored. Every such value that reaches
 * an `href`, an `<iframe src>` or `window.open` goes through here first.
 *
 * Why the render side must check: React 18 renders `href="javascript:..."`
 * as written (it only warns in development), and the CSP allows inline script,
 * so one stored `javascript:` or `data:` URL runs on our origin with the
 * viewer's session. The database does not stop it. Measured on prod
 * 2026-09-27, read-only: anyone holding the anon key can rewrite
 * `website_url` and `donation_url` on all 631 orgs through the
 * `nonprofits_public` view (MAP-1), and any signup with a confirmed email can
 * rewrite them on 627 of them through a pending claim.
 *
 * The rule, which is the one every local copy of this check already applied:
 * the trimmed value must start with `http://` or `https://` and parse as a web
 * URL with a host. Then it comes back exactly as stored, so every link that
 * works today keeps the same href. Anything else is no link: javascript:,
 * data:, vbscript:, file:, blob:, mailto:, a bare "example.org", a
 * protocol-relative "//example.org", and text that does not parse.
 *
 * First written 2026-06-12 (commit 5ac3d0832) for the nonprofit links of that
 * time. Its callers were removed by 2026-07-21, it sat unused, and local
 * copies of the check grew up in its place. This is that guard again, with
 * callers, and it is where a new sink should come.
 */

const HTTP_PREFIX = /^https?:\/\//i;

/** The stored value if it is a safe http(s) link, else undefined. */
export function safeExternalHref(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!HTTP_PREFIX.test(trimmed)) return undefined;
  try {
    const { protocol, hostname } = new URL(trimmed);
    return (protocol === 'https:' || protocol === 'http:') && hostname ? trimmed : undefined;
  } catch {
    return undefined;
  }
}
