/**
 * Pure model for the redesigned (preview) nonprofit first view.
 *
 * Everything here is deterministic and unit-tested:
 *  - resolveGivingStatus: the verification gate. Online giving only unlocks on
 *    a verified org with live Stripe Connect charges. Brand, tier, and payment
 *    never move this. It fixes the current behaviour where donation UI showed
 *    for unverified / unclaimed orgs (gated only on owner_id).
 *  - resolvePurposeLine: the one-line "what they do".
 *  - accent helpers: keep an org's brand accent legible on the dark stage and
 *    pick a readable text color for the accent-filled button.
 *  - youTubeId / youTubeThumbnail: kept as thin wrappers over `filmEmbed`,
 *    which is now the one resolver and understands Vimeo as well.
 */
import { filmThumbnail, resolveFilmEmbed } from './filmEmbed';
import { resolveTransparency, type TransparencyModel } from './transparencyModel';
import { relativeLuminance } from '../theme/contrast';
import { deShout, isPlaceholderProse } from './deShout';

// The donation gate lives in `givingStatus.ts`. Imported because this model
// composes it, and re-exported so every existing importer is unchanged. See
// that file for why it is a separate concern.
import { resolveGivingStatus, type GivingStatus } from './givingStatus';
import { safeExternalHref } from '@lib/url/safeExternalHref';

// `GivingStatusInput` is deliberately NOT re-exported: nothing outside
// `givingStatus.ts` consumes it, and a re-export nobody imports is dead code
// the knip ratchet counts. Import it from `./givingStatus` if that changes.
export { resolveGivingStatus, type GivingState, type GivingStatus } from './givingStatus';

export interface PurposeLineInput {
  mission_statement?: string | null;
  tagline?: string | null;
  description?: string | null;
  issue?: string | null;
  /**
   * Names restored verbatim when a shouted import is rewritten. The org's own
   * name, its city and its state. See `deShout`.
   */
  properNouns?: ReadonlyArray<string | null | undefined>;
}

export interface PurposeLine {
  text: string;
}

const PURPOSE_MAX = 240;

/**
 * Pick the best available "what they do" text: the org's own words first
 * (mission statement, tagline), then the compiled description or scraped issue.
 *
 * **The provenance label was removed on 2026-08-12 and this is deliberate.** The
 * line used to carry a `source` of either "Provided by the organization" or
 * "Summary compiled from public sources", printed in grey under the synopsis.
 * Dishant read it on a live profile and cut it: on a listing the synopsis is the
 * synopsis, and a hedge under every one of them made a thin profile look
 * disowned. Nothing now claims the organization wrote this text, which is the
 * property that mattered; the label is gone rather than narrowed because
 * printing only the positive half would have made an unlabelled line read as
 * authored by omission.
 */
export function resolvePurposeLine(np: PurposeLineInput): PurposeLine {
  // Filing placeholders ("SEE SCHEDULE O") are treated as absent so the next
  // candidate gets its turn, rather than printing a 990 cross-reference at a
  // donor. De-shouting runs BEFORE the truncation so the 240-character budget
  // is spent on readable prose, and so a restored name is never cut in half.
  const text = firstNonEmpty(
    ...[np.mission_statement, np.tagline, np.description, np.issue].map((value) =>
      isPlaceholderProse(value) ? null : value,
    ),
  );
  if (!text) return { text: '' };
  return { text: truncate(deShout(text, { properNouns: np.properNouns }), PURPOSE_MAX) };
}

export interface PreviewCampaign {
  id: string;
  name: string;
  summary?: string | null;
  goal?: number | null;
  raised?: number | null;
}

/** A program the organization chose to show publicly. */
export interface PreviewProgram {
  id: string;
  name: string;
  blurb: string | null;
  imageUrl: string | null;
}

/** A public event still ahead of us. */
export interface PreviewEvent {
  id: string;
  title: string;
  blurb: string | null;
  imageUrl: string | null;
  /** ISO timestamp. Formatting is the view's job, not the model's. */
  startsAt: string | null;
}

/** One social presence. `kind` drives which glyph renders. */
export interface PreviewSocialLink {
  kind: 'facebook' | 'instagram' | 'x' | 'linkedin' | 'youtube';
  label: string;
  url: string;
}

/** Everything the first view needs, resolved from a loose nonprofit record. */
/** One film on the profile. */
export interface PreviewFilm {
  id: string;
  videoUrl: string;
  title: string | null;
}

/**
 * Films, from the list when the caller has one and from the scalar when it does
 * not. Rows without a usable link are dropped rather than rendered as an empty
 * frame, which is the same rule ProfileFilm applies to a single film.
 */
export function resolveFilms(rec: Record<string, unknown>): PreviewFilm[] {
  const raw = rec.films;
  if (Array.isArray(raw)) {
    return raw
      .map((entry, i) => {
        const row = (entry ?? {}) as Record<string, unknown>;
        const url = typeof row.videoUrl === 'string' ? row.videoUrl : null;
        const legacy = typeof row.video_url === 'string' ? row.video_url : null;
        const href = url ?? legacy;
        if (!href) return null;
        const id = typeof row.id === 'string' ? row.id : `film-${i}`;
        const title = typeof row.title === 'string' ? row.title : null;
        return { id, videoUrl: href, title };
      })
      .filter((f): f is PreviewFilm => f !== null);
  }
  const scalar = rec.video_url ?? rec.videoUrl;
  if (typeof scalar === 'string' && scalar.trim()) {
    return [{ id: 'video_url', videoUrl: scalar, title: null }];
  }
  return [];
}

export interface PreviewModel {
  name: string;
  /**
   * "Category · Location", the line above the name.
   *
   * KEPT, BUT NO LONGER THE HERO'S ADDRESS. The hero prints the category as a
   * colored pill and the address as its own Google Maps link, both from the
   * fields below. This stays because it is the compact one-line identity other
   * surfaces (share cards, hover cards) still want, and because deriving it here
   * once is better than three consumers re-joining the same two columns.
   */
  kicker: string;
  /** Primary category, already reduced to the first segment. */
  category: string;
  /** The organization's stated address, as one line. */
  address: string;
  /** ISO 3166-1 alpha-2. Drives every jurisdiction-shaped label on the profile. */
  countryCode: string | null;
  /** US public record, when present. Never inferred from the identifier. */
  taxClassification: string | null;
  irsSubsection: string | null;
  logoUrl: string | null;
  ein: string | null;
  heroImageUrl: string | null;
  websiteUrl: string | null;
  socials: PreviewSocialLink[];
  purpose: PurposeLine;
  giving: GivingStatus;
  campaigns: PreviewCampaign[];
  programs: PreviewProgram[];
  events: PreviewEvent[];
  /**
   * The organization's FIRST film, kept for every caller that still reads one.
   * `films` is the real list; this stays the head of it.
   */
  videoUrl: string | null;
  /**
   * Every film the organization publishes, in profile order.
   *
   * The profile held exactly one film until 2026-09-02, in the
   * `nonprofits.video_url` scalar. An organization with two had nowhere to put
   * the second. Rows now come from `nonprofit_films`; when a caller supplies
   * none, the scalar is read as a one-film list so nothing regresses for an
   * organization that has not touched the new table.
   */
  films: PreviewFilm[];
  /**
   * What the organization publishes about its finances, reach and filings.
   * `isEmpty` when they have published none of it, which renders no block.
   */
  transparency: TransparencyModel;
}

/**
 * Column to glyph, in the order they render. Scout's discovery step already collects every
 * one of these (`officialIdentity.social_links`), so for a scouted organization they are
 * usually populated. Only links that actually exist appear: an empty row of dead icons reads
 * as neglect rather than reach.
 */
const SOCIAL_FIELDS: ReadonlyArray<{
  key: string;
  kind: PreviewSocialLink['kind'];
  label: string;
}> = [
  { key: 'facebook_url', kind: 'facebook', label: 'Facebook' },
  { key: 'instagram_url', kind: 'instagram', label: 'Instagram' },
  { key: 'twitter_url', kind: 'x', label: 'X' },
  { key: 'linkedin_url', kind: 'linkedin', label: 'LinkedIn' },
  { key: 'youtube_url', kind: 'youtube', label: 'YouTube' },
];

/** Rows the fetch already returns. Kept loose because both tables are read with select('*'). */
type LooseRow = Record<string, unknown>;

function rowsOf(rec: Record<string, unknown>, key: string): LooseRow[] {
  return Array.isArray(rec[key]) ? (rec[key] as LooseRow[]) : [];
}

function text(row: LooseRow, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Programs the organization publishes. The fetch already filters to active rows the org chose
 * to show, so this only shapes them. A program with no name is dropped rather than rendered
 * as an untitled card.
 */
export function resolvePrograms(rec: Record<string, unknown>): PreviewProgram[] {
  return rowsOf(rec, 'live_programs')
    .map((row) => ({
      id: String(row.id ?? ''),
      name: text(row, 'name') ?? '',
      blurb: text(row, 'public_blurb', 'description'),
      imageUrl: text(row, 'cover_image_url'),
    }))
    .filter((program) => program.id && program.name);
}

/**
 * Upcoming public events. The fetch filters is_public and the date window, so this shapes and
 * caps. Twelve is more than any rail will show at once and keeps a pathological row bounded.
 */
export function resolveEvents(rec: Record<string, unknown>): PreviewEvent[] {
  return rowsOf(rec, 'events')
    .map((row) => ({
      id: String(row.id ?? ''),
      title: text(row, 'title') ?? '',
      blurb: text(row, 'description'),
      imageUrl: text(row, 'image_url', 'header_image_url'),
      startsAt: text(row, 'event_date'),
    }))
    .filter((event) => event.id && event.title)
    .slice(0, 12);
}

/** Resolve the social row, dropping anything that is not a usable http(s) link. */
export function resolveSocialLinks(rec: Record<string, unknown>): PreviewSocialLink[] {
  const out: PreviewSocialLink[] = [];
  for (const field of SOCIAL_FIELDS) {
    const url = safeExternalHref(rec[field.key]);
    if (!url) continue;
    out.push({ kind: field.kind, label: field.label, url });
  }
  return out;
}

/**
 * Map a fetched nonprofit record (loose, index-signature shape) into the
 * resolved first-view model. Shared by the map profile so the same gate and
 * purpose logic drives every surface.
 */
export function resolvePreviewModel(rec: Record<string, unknown>): PreviewModel {
  const str = (k: string): string | null =>
    typeof rec[k] === 'string' ? (rec[k] as string) : null;
  const bool = (k: string): boolean | null =>
    typeof rec[k] === 'boolean' ? (rec[k] as boolean) : null;

  const location = str('location') ?? str('service_geography') ?? '';
  const category = (str('category') ?? '').split(',')[0]?.trim() || 'Nonprofit';
  const kicker = [category, location].filter(Boolean).join(' · ');

  const liveCampaigns = Array.isArray(rec.live_campaigns)
    ? (rec.live_campaigns as Array<Record<string, unknown>>)
    : [];
  const campaigns: PreviewCampaign[] = liveCampaigns.map((c) => ({
    id: String(c.id ?? ''),
    name: String(c.name ?? 'Campaign'),
    summary: typeof c.description === 'string' ? c.description : null,
    goal: typeof c.goal === 'number' ? c.goal : null,
    raised: typeof c.raised === 'number' ? c.raised : null,
  }));

  return {
    name: str('name') ?? 'Nonprofit',
    kicker,
    category,
    address: location,
    /*
     * `jurisdiction_code` is the stamped resolution and wins; `country` is the
     * raw import field and is the fallback. Null rather than 'US' so the
     * consumer's own default is the single place that decision lives: baking US
     * in here would make an unstamped foreign org indistinguishable from a
     * genuinely American one at every call site downstream.
     */
    countryCode: str('jurisdiction_code') ?? str('country'),
    taxClassification: str('tax_classification'),
    irsSubsection: str('irs_subsection') ?? str('subsection'),
    logoUrl: str('logo_url') ?? str('logoUrl'),
    ein: str('ein'),
    heroImageUrl: str('hero_image_url') ?? filmThumbnail(str('video_url') ?? str('videoUrl')),
    // `donation_url` is deliberately NOT a fallback here any more. It used to
    // stand in for a missing website, which meant "Visit website" could drop a
    // visitor straight onto a payment form they had not asked for. The donate
    // page now has its own destination on the giving control below.
    websiteUrl: safeExternalHref(str('website_url') ?? str('websiteUrl')) ?? null,
    socials: resolveSocialLinks(rec),
    programs: resolvePrograms(rec),
    events: resolveEvents(rec),
    videoUrl: resolveFilms(rec)[0]?.videoUrl ?? null,
    films: resolveFilms(rec),
    transparency: resolveTransparency(rec),
    purpose: resolvePurposeLine({
      mission_statement: str('mission_statement'),
      tagline: str('tagline'),
      description: str('description'),
      issue: str('issue'),
      properNouns: [str('name'), str('city'), str('state')],
    }),
    giving: resolveGivingStatus({
      verification_status: str('verification_status'),
      owner_id: str('owner_id'),
      charges_enabled: bool('charges_enabled'),
      allow_donations: bool('allow_donations'),
      donation_url: str('donation_url'),
    }),
    campaigns,
  };
}

/** Text color to place ON an accent-filled surface such as the Give button. */
export function onAccentText(accentHex: string): string {
  return relativeLuminance(accentHex) > 0.45 ? '#201803' : '#ffffff';
}

/** Lift a dark brand accent so it stays legible as text or icon on the dark stage. */
export function legibleAccent(accentHex: string): string {
  const lum = relativeLuminance(accentHex);
  if (lum >= 0.3) return accentHex;
  return lightenHex(accentHex, Math.min(0.62, 0.55 - lum));
}

/**
 * Extract a YouTube id. Returns null for anything that is not a YouTube url.
 *
 * Moved here from `ProfileFilmStage` when that component was retired, so the
 * billboard hero does not import a film module that no longer renders anything.
 * The `shorts/` form is part of the pattern: it was in the film stage's copy and
 * not in the thumbnail's, which is why they are now one function.
 */
export function youTubeId(url?: string | null): string | null {
  const embed = resolveFilmEmbed(url);
  return embed?.provider === 'youtube' ? embed.id : null;
}

/**
 * A poster still for a film link, or null when the host does not offer one
 * without a round trip. Named for YouTube because that is the only host that
 * does; `filmEmbed.ts` carries why Vimeo has none.
 */
export function youTubeThumbnail(url?: string | null): string | null {
  return filmThumbnail(url);
}

function firstNonEmpty(...vals: Array<string | null | undefined>): string {
  for (const v of vals) {
    if (v && v.trim()) return v.trim();
  }
  return '';
}

function truncate(s: string, max: number): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:\s]+$/, '')}…`;
}

function parseHex(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const int = parseInt(h, 16);
  if (Number.isNaN(int) || h.length !== 6) return [255, 255, 255];
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function lightenHex(hex: string, t: number): string {
  const [r, g, b] = parseHex(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}
