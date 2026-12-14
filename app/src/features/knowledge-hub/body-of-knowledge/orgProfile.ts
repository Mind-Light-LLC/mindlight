/**
 * Org profile composer: the `nonprofits` row reduced to the identity a reader needs
 * at the top of the page (the lede) and the at-a-glance facts beside it (the infobox).
 *
 * WHY. The hub only ever received a `nonprofitId`, so `BodyOfKnowledgeTab` hardcoded
 * `orgName = null` and the page could not say whose organization it was describing.
 * A page about a nonprofit that cannot name the nonprofit is not a profile. This is
 * the shape that fixes it.
 *
 * FIELD CHOICE. The `nonprofits` table has ~170 columns. We deliberately surface only
 * the durable, factual, non-sensitive identity fields a reader would expect in an
 * encyclopedia infobox. Explicitly NOT here: trust_score / quality_score / financial
 * grade (internal scoring, not facts about the org), donor identities or counts, and
 * anything MLII-derived. Finances stay at the coarse annual level the org itself
 * publishes on a 990.
 *
 * Pure and deterministic: no clock, no I/O, no React. Every value is rendered as a
 * string here so the component stays dumb and the formatting is unit-testable.
 */
import { isVerifiedNonprofitStatus } from '@config/verifiedStatuses';

/** The narrow read of `nonprofits` this page needs. All optional: rows are sparse. */
export interface OrgProfileSource {
  name?: string | null;
  tagline?: string | null;
  description?: string | null;
  mission_statement?: string | null;
  ein?: string | null;
  founded_year?: number | string | null;
  category?: string | null;
  location?: string | null;
  mailing_address?: string | null;
  city?: string | null;
  state?: string | null;
  website_url?: string | null;
  logo_url?: string | null;
  team_size?: number | string | null;
  volunteer_count?: number | string | null;
  annual_revenue?: number | string | null;
  annual_expenses?: number | string | null;
  people_served_annually?: number | string | null;
  service_area?: string | null;
  verification_status?: string | null;
}

/** One label/value row of the infobox. */
export interface InfoboxItem {
  label: string;
  value: string;
  /** Rendered as a link when present. */
  href?: string;
}

export interface OrgProfile {
  name: string | null;
  tagline: string | null;
  /** The opening paragraph: the org's own description, or its mission. */
  lede: string | null;
  logoUrl: string | null;
  verified: boolean;
  infobox: InfoboxItem[];
}

const clean = (value: unknown): string | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const toNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Strip formatting characters, then REQUIRE at least one digit. Without that check
  // `Number('')` is 0, so a junk string like 'unknown' would render as "$0": a
  // fabricated figure, which is worse than showing nothing.
  const stripped = value.replace(/[^0-9.-]/g, '');
  if (!/\d/.test(stripped)) return null;
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Whole-dollar USD. No cents: these are annual 990-scale figures, not transactions. */
export function formatUsd(value: unknown): string | null {
  const amount = toNumber(value);
  if (amount === null) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Grouped integer, e.g. 12,400. Returns null for a non-number so the row is dropped. */
export function formatCount(value: unknown): string | null {
  const count = toNumber(value);
  if (count === null) return null;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(count);
}

/** EIN as NN-NNNNNNN when it is 9 digits; otherwise passed through as stored. */
export function formatEin(value: unknown): string | null {
  const raw = clean(value);
  if (raw === null) return null;
  const digits = raw.replace(/\D/g, '');
  return digits.length === 9 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : raw;
}

/**
 * The street address when we hold one, else "Portland, OR" from the parts.
 *
 * This read city + state only, so an organization whose full address was
 * already stored saw it collapsed to a city. LA Regional Food Bank had
 * "1734 E 41st St, Vernon, CA 90058" on the record and the infobox showed
 * "Vernon, CA". The data was right and the display was lossy.
 */
export function formatPlace(source: OrgProfileSource): string | null {
  const street = clean(source.mailing_address);
  if (street) return street;
  const city = clean(source.city);
  const state = clean(source.state);
  if (city && state) return `${city}, ${state}`;
  return city ?? state ?? clean(source.location);
}

/** Strip the scheme for display; the full url still rides in `href`. */
function displayHost(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function buildOrgProfile(source: OrgProfileSource | null): OrgProfile {
  if (!source) {
    return { name: null, tagline: null, lede: null, logoUrl: null, verified: false, infobox: [] };
  }

  const website = clean(source.website_url);
  const items: InfoboxItem[] = [];
  const push = (label: string, value: string | null, href?: string) => {
    if (value !== null) items.push(href ? { label, value, href } : { label, value });
  };

  push('Category', clean(source.category));
  push('Founded', clean(source.founded_year));
  push('EIN', formatEin(source.ein));
  push('Location', formatPlace(source));
  push('Service area', clean(source.service_area));
  push('Team', formatCount(source.team_size));
  push('Volunteers', formatCount(source.volunteer_count));
  // Kept short: the infobox label column is ~5.5rem, and the long form wrapped to
  // three lines against a one-line value.
  push('People served', formatCount(source.people_served_annually));
  push('Annual revenue', formatUsd(source.annual_revenue));
  push('Annual expenses', formatUsd(source.annual_expenses));
  if (website) push('Website', displayHost(website), website);

  return {
    name: clean(source.name),
    tagline: clean(source.tagline),
    // The description is the org's own prose; mission is the fallback so the page
    // still opens with a sentence rather than an empty slot.
    lede: clean(source.description) ?? clean(source.mission_statement),
    logoUrl: clean(source.logo_url),
    verified: isVerifiedNonprofitStatus(clean(source.verification_status)),
    infobox: items,
  };
}
