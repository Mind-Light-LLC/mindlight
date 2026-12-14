/**
 * URL and message builders for an organization's public volunteer page.
 *
 * PURE TS on purpose: no React, no `@api`, no browser globals. The Promote
 * subtab in the workspace and the public page itself both have to agree on the
 * exact address, and the defect this module closes is that they did not. The
 * workspace printed `mindlight.studio/volunteer/<slug>` from its own inline
 * slug expression while no `/volunteer/` route existed at all, so the one
 * address a nonprofit was told to hand out went nowhere.
 *
 * The slug is produced by `slugifyOrgName` from `@features/discovery-public`,
 * which is the same function `resolveNonprofitRouteId` uses to resolve the
 * route parameter back to an organization. Callers pass the slug in; this
 * module never derives one, so the two can never drift apart again.
 */

/**
 * The canonical public origin. `www`, not the apex, matching `SITE.url` in
 * `PageMeta` and `SITE_ORIGIN` in `scripts/tools/seo/publicRoutes.mjs`: the
 * apex 307s here, and a link a nonprofit prints on a flyer should not spend a
 * redirect.
 */
export const VOLUNTEER_SIGNUP_ORIGIN = 'https://www.mindlight.studio';

/** The query flag the page reads to drop its outer chrome for an iframe. */
export const VOLUNTEER_EMBED_PARAM = 'embed';

function trimTrailingSlash(origin: string): string {
  return origin.replace(/\/+$/, '');
}

/** Router path for the public volunteer page. */
export function buildVolunteerSignupPath(idOrSlug: string): string {
  return `/volunteer/${encodeURIComponent(idOrSlug)}`;
}

/**
 * Absolute URL, which is what gets copied, encoded into a QR, and embedded.
 *
 * `origin` exists so a workspace running on a preview deployment copies a link
 * that works there instead of one pointing at production.
 */
export function volunteerSignupUrl(
  idOrSlug: string,
  origin: string = VOLUNTEER_SIGNUP_ORIGIN,
): string {
  const base = trimTrailingSlash(origin) || VOLUNTEER_SIGNUP_ORIGIN;
  return `${base}${buildVolunteerSignupPath(idOrSlug)}`;
}

/** The same URL with the scheme dropped, for display in a compact field. */
export function displayVolunteerSignupUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

/** The embeddable form of the page: same route, no outer chrome. */
export function volunteerEmbedUrl(
  idOrSlug: string,
  origin: string = VOLUNTEER_SIGNUP_ORIGIN,
): string {
  return `${volunteerSignupUrl(idOrSlug, origin)}?${VOLUNTEER_EMBED_PARAM}=1`;
}

/**
 * An iframe snippet a nonprofit can paste into their own site.
 *
 * This works rather than merely looking like it does: CloudFront response headers sets
 * `frame-ancestors https:` in the Content-Security-Policy and no
 * X-Frame-Options header, so any https site may frame this page. Checked
 * against the header block, not remembered.
 */
export function buildVolunteerEmbedSnippet(input: {
  idOrSlug: string;
  orgName?: string | null;
  origin?: string;
  height?: number;
}): string {
  const { idOrSlug, orgName, origin, height = 720 } = input;
  const title = orgName?.trim() ? `Volunteer with ${orgName.trim()}` : 'Volunteer opportunities';
  return [
    `<iframe src="${volunteerEmbedUrl(idOrSlug, origin)}"`,
    `  title="${escapeAttribute(title)}"`,
    `  width="100%" height="${height}" loading="lazy"`,
    `  style="border:0;border-radius:16px;max-width:820px"></iframe>`,
  ].join('\n');
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export interface VolunteerEnquiryInput {
  /** Where the message goes. Callers must not invent one; see the page. */
  email: string;
  orgName?: string | null;
  opportunityTitle?: string | null;
  /** The page the visitor is on, so staff can see which posting was read. */
  pageUrl?: string | null;
}

/**
 * A prefilled mailto for a visitor who wants to volunteer.
 *
 * This is the honest capture channel available today, and the body says what it
 * is. `volunteer_signups` requires a `profile_id`, so a row cannot be written
 * for a stranger without an account; giving them a mail draft addressed to the
 * team that posted the role reaches a human without pretending a funnel exists
 * that does not. See the README for what an anonymous write would need.
 */
export function buildVolunteerEnquiryMailto(input: VolunteerEnquiryInput): string {
  const org = input.orgName?.trim() || 'there';
  const role = input.opportunityTitle?.trim();
  const subject = role ? `Volunteering: ${role}` : `Volunteering with ${org}`;
  const lines = [
    `Hi ${org},`,
    '',
    role
      ? `I saw the "${role}" volunteer opportunity and I would like to help.`
      : 'I would like to volunteer with you.',
    '',
    'A little about me:',
    'Name:',
    'Phone:',
    'When I am available:',
    'Anything useful I bring:',
    '',
  ];
  if (input.pageUrl) lines.push(`(Sent from ${input.pageUrl})`);

  const params = new URLSearchParams({ subject, body: lines.join('\n') });
  // URLSearchParams encodes a space as `+`, which mail clients render literally
  // in a body. %20 is correct in both a query and a mailto.
  return `mailto:${input.email}?${params.toString().replace(/\+/g, '%20')}`;
}
