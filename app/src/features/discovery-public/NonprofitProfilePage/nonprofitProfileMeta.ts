/**
 * Pure SEO helpers for the public nonprofit profile page.
 *
 * Builds the per-org <title>/description and a schema.org NGO block from the
 * same public-safe record the page renders. Deliberately makes NO verification
 * or trust claim (verification signals are not part of the public read), and
 * never emits internal scores or PII.
 */
import type { PreviewModel } from '../previewProfile/previewProfileModel';

const str = (rec: Record<string, unknown>, k: string): string | null =>
  typeof rec[k] === 'string' && (rec[k] as string).trim() ? (rec[k] as string).trim() : null;

export interface ProfileMeta {
  title: string;
  description: string;
  image?: string;
}

/** Per-org <title> + meta description for the profile page. */
export function buildProfileMeta(
  model: PreviewModel,
  record: Record<string, unknown>,
): ProfileMeta {
  const location = str(record, 'location') ?? str(record, 'service_geography');
  const title = location ? `${model.name} — ${location}` : model.name;
  const description =
    model.purpose.text ||
    `${model.name} is a nonprofit organization${
      location ? ` serving ${location}` : ''
    }. See their mission, programs, and how to support them on Mind Light.`;
  return {
    title,
    description,
    image: model.logoUrl ?? model.heroImageUrl ?? undefined,
  };
}

/** schema.org NGO block for the profile page (Organization subtype for nonprofits). */
export function buildNonprofitJsonLd(
  model: PreviewModel,
  record: Record<string, unknown>,
  canonicalUrl: string,
): Record<string, unknown> {
  const sameAs = [
    str(record, 'website_url'),
    str(record, 'facebook_url'),
    str(record, 'instagram_url'),
    str(record, 'linkedin_url'),
    str(record, 'twitter_url'),
    str(record, 'youtube_url'),
  ].filter((u): u is string => Boolean(u));

  const location = str(record, 'location') ?? str(record, 'service_geography');

  return {
    '@context': 'https://schema.org',
    '@type': 'NGO',
    name: model.name,
    url: canonicalUrl,
    ...(model.purpose.text ? { description: model.purpose.text } : {}),
    ...(model.logoUrl ? { logo: model.logoUrl } : {}),
    ...(model.ein
      ? { identifier: { '@type': 'PropertyValue', propertyID: 'EIN', value: model.ein } }
      : {}),
    ...(location ? { areaServed: location } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}
