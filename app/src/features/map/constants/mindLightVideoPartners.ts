import type { DiscoveryNonprofit } from '../types';

/**
 * The nonprofits Mind Light Films has actually made a film for.
 *
 * Curated on purpose, and NOT inferred from `video_url`: an org that embeds a video
 * it shot itself has a video story, but it is not someone we worked with, and the
 * "Has Video Story" filter is answering the second question.
 *
 * The source of truth for WHO belongs here is the film catalog
 * (`video-production/data/catalog.ts`), the same list `/work` builds its organization
 * page from. `videoPartnerCatalogParity.test.ts` holds this file to it, so shipping a
 * film for a new nonprofit fails the build until the org is added here. That test is
 * the only reason this hand-written list is allowed to exist next to a derived one.
 *
 * Matching is by name because that is all the public map feed carries for an org that
 * has not claimed its listing. Two shapes, because one was not enough:
 *
 *   tokenSets  every token must appear in the normalized name. Good for long names
 *              that survive rewording ("Culver Palms Meals on Wheels" vs "Meals on
 *              Wheels: Culver Palms").
 *   exactNames the whole normalized name, for orgs whose name is a common word. STARS
 *              needs this: a bare `stars` token would also claim STARS Foundation,
 *              which is a different organization we have never filmed.
 */
interface VideoPartnerEntry {
  /** The client name as `video-production/data/catalog.ts` spells it. The tie to the work. */
  readonly client: string;
  /** Matches when the whole normalized name is one of these. */
  readonly exactNames?: readonly string[];
  /** Matches when every token appears somewhere in the normalized name. */
  readonly tokenSets?: readonly (readonly string[])[];
}

const MIND_LIGHT_VIDEO_PARTNERS: readonly VideoPartnerEntry[] = [
  { client: 'CARECEN-LA', tokenSets: [['carecen', 'la']] },
  { client: 'STARS', exactNames: ['stars'], tokenSets: [['stars', 'pasadena']] },
  {
    client: "All People's Community Center",
    tokenSets: [['all', 'peoples', 'community', 'center']],
  },
  {
    client: 'East Meets West Parent Education Club',
    tokenSets: [['east', 'meets', 'west', 'parent', 'education']],
  },
  {
    client: 'Culver Palms Meals on Wheels',
    tokenSets: [['meals', 'wheels', 'culver', 'palms']],
  },
];

/**
 * Apostrophes close up rather than splitting the word, so "All People's" and
 * "All Peoples" normalize the same. They were two different orgs to this file until
 * 2026-08-25: the catalog spells it with the apostrophe, the map row without, and the
 * `peoples` token matched only the row. Every other mark becomes a space.
 */
function normalizeOrgName(name: string | null | undefined): string {
  return (name || '')
    .toLowerCase()
    .replace(/['‘’]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesEntry(normalized: string, entry: VideoPartnerEntry): boolean {
  if (entry.exactNames?.some((name) => normalizeOrgName(name) === normalized)) return true;
  return Boolean(
    entry.tokenSets?.some((tokens) => tokens.every((token) => normalized.includes(token))),
  );
}

/** True only for nonprofits Mind Light has produced films with (explicit roster). */
export function isMindLightVideoPartner(nonprofit: DiscoveryNonprofit | null | undefined): boolean {
  if (!nonprofit?.name) return false;
  const normalized = normalizeOrgName(nonprofit.name);
  if (!normalized) return false;
  return MIND_LIGHT_VIDEO_PARTNERS.some((entry) => matchesEntry(normalized, entry));
}

/** The client names this roster covers, for tests and diagnostics. */
export function mindLightVideoPartnerClients(): string[] {
  return MIND_LIGHT_VIDEO_PARTNERS.map((entry) => entry.client);
}
