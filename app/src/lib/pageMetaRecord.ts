/**
 * The pure half of PageMeta: the site constants, the per-type JSON-LD, and the
 * resolved head record every page publishes.
 *
 * Split out of PageMeta.tsx on 2026-09-22 (T430) so the build can write a
 * route's <head> without a browser. Nonprofit profile pages are generated from
 * a template at build time (scripts/tools/seo/profilePages.mjs), and the head
 * they carry must be the same one the live page publishes, so both call
 * `resolvePageMeta` here rather than keeping two copies that drift.
 *
 * No React, no window, no aliases beyond @data: this module is bundled by
 * esbuild for Node, so anything it imports must run outside the browser.
 */
import { FAQ_FALLBACK_CATEGORIES, flattenFaq } from '@data/faqFallback';

export const SITE = {
  name: 'Mind Light',
  // www, not the apex: the apex 307-redirects here, and this value becomes every
  // page's <link rel="canonical">. Keep in step with SITE_ORIGIN in
  // scripts/tools/seo/publicRoutes.mjs.
  url: 'https://www.mindlight.studio',
  logo: 'https://www.mindlight.studio/images/mind-light-logo.svg',
  ogImage: 'https://www.mindlight.studio/og-image.png',
  company: 'Mind Light, PBC',
  description:
    'The operating system for nonprofit organizations. AI-powered grant writing, donor management, fundraising, and operations — all in one platform.',
  slogan: 'Helping those that help the world.',
  knowsAbout: [
    'Nonprofit management software',
    'AI grant writing for nonprofits',
    'Donor management',
    'Fundraising technology',
    'Nonprofit financial dashboards',
    'Philanthropic infrastructure',
    '501(c)(3) technology',
  ],
  // Verified public profiles for entity disambiguation (schema.org sameAs).
  // Populate with confirmed URLs (LinkedIn, X, Crunchbase, GitHub) — leave a URL
  // out rather than guessing; an empty list is better than a wrong one.
  sameAs: [] as string[],
};

/** Humanizes a path segment for breadcrumbs (with a few known-acronym overrides). */
const SEGMENT_LABELS: Record<string, string> = {
  'use-cases': 'Use Cases',
  'ai-governance': 'AI Governance',
  faq: 'FAQ',
  'why-trust-us': 'Why Trust Us',
};
const humanizeSegment = (seg: string) =>
  SEGMENT_LABELS[seg] ?? seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Builds a schema.org BreadcrumbList for any non-home path. */
const buildBreadcrumb = (path: string, title: string) => {
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const items = [{ name: 'Home', url: SITE.url }];
  let acc = '';
  segments.forEach((seg, i) => {
    acc += `/${seg}`;
    const isLast = i === segments.length - 1;
    items.push({ name: isLast ? title : humanizeSegment(seg), url: `${SITE.url}${acc}` });
  });
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
};

/**
 * Build JSON-LD structured data based on page type.
 * AI agents and Google parse this to understand what each page represents.
 */
const buildJsonLd = ({ title, description, path, type, features, price }) => {
  const url = `${SITE.url}${path}`;
  const schemas = [];

  // Always include Organization schema on every page
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE.company,
    alternateName: SITE.name,
    url: SITE.url,
    logo: SITE.logo,
    description: SITE.description,
    slogan: SITE.slogan,
    knowsAbout: SITE.knowsAbout,
    areaServed: 'US',
    ...(SITE.sameAs.length ? { sameAs: SITE.sameAs } : {}),
    contactPoint: {
      '@type': 'ContactPoint',
      url: `${SITE.url}/contact`,
      contactType: 'customer support',
    },
  });

  // WebSite schema
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE.name,
    url: SITE.url,
    description: SITE.description,
    inLanguage: 'en-US',
    publisher: { '@type': 'Organization', name: SITE.company, url: SITE.url },
  });

  // Breadcrumbs on every non-home page (Google + AI navigation context)
  const breadcrumb = buildBreadcrumb(path, title);
  if (breadcrumb) schemas.push(breadcrumb);

  // Page-specific schemas
  switch (type) {
    case 'product':
    case 'feature':
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: title === SITE.name ? SITE.name : `${SITE.name} - ${title}`,
        url,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description,
        offers: price
          ? {
              '@type': 'Offer',
              price: price.amount || '0',
              priceCurrency: 'USD',
              description: price.description || 'Free tier available',
            }
          : {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
              description: 'Free tier available. Paid plans start at $50/month.',
            },
        ...(features ? { featureList: features.join(', ') } : {}),
        provider: {
          '@type': 'Organization',
          name: SITE.company,
          url: SITE.url,
        },
      });
      break;

    case 'pricing':
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url,
        description,
        mainEntity: {
          '@type': 'SoftwareApplication',
          name: SITE.name,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          offers: [
            {
              '@type': 'Offer',
              name: 'Free',
              price: '0',
              priceCurrency: 'USD',
              description: 'Core platform access for nonprofit organizations.',
            },
            {
              '@type': 'Offer',
              name: 'Plus',
              price: '50',
              priceCurrency: 'USD',
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                billingDuration: 'P1M',
              },
              description:
                'The full workspace with standard organization capacity and unlimited team members.',
            },
            {
              '@type': 'Offer',
              name: 'Pro',
              price: '250',
              priceCurrency: 'USD',
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                billingDuration: 'P1M',
              },
              description:
                'Expanded organization capacity, Auto mode, and donor intelligence with unlimited team members.',
            },
          ],
        },
      });
      break;

    case 'faq':
      // FAQPage schema with real Q&A — high-value for AI answer engines and
      // Google FAQ rich results. Sourced from the same fallback the page renders.
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        name: title,
        url,
        description,
        mainEntity: flattenFaq(FAQ_FALLBACK_CATEGORIES).map((qa) => ({
          '@type': 'Question',
          name: qa.question,
          acceptedAnswer: { '@type': 'Answer', text: qa.answer },
        })),
      });
      break;

    case 'about':
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: title,
        url,
        description,
        mainEntity: {
          '@type': 'Organization',
          name: SITE.company,
          url: SITE.url,
          foundingLocation: 'United States',
          slogan: SITE.slogan,
          knowsAbout: SITE.knowsAbout,
        },
      });
      break;

    default:
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url,
        description,
        isPartOf: {
          '@type': 'WebSite',
          name: SITE.name,
          url: SITE.url,
        },
      });
  }

  return schemas;
};

export interface PageMetaInput {
  title: string;
  description: string;
  path?: string;
  type?: string;
  image?: string;
  features?: string[];
  price?: { amount: string; description: string };
  noindex?: boolean;
  /** Extra schema.org JSON-LD to append (e.g. a per-entity NGO/Organization block). */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

/** The resolved head for one route: what PageMeta renders and publishes. */
export interface ResolvedPageMeta {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  noindex: boolean;
  schemas: Record<string, unknown>[];
}

export function resolvePageMeta({
  title,
  description,
  path = '/',
  type = 'page',
  image,
  features,
  price,
  noindex = false,
  jsonLd,
}: PageMetaInput): ResolvedPageMeta {
  // Prevent "Mind Light | Mind Light" when an unconfigured route passes "Mind Light" as the title
  const fullTitle =
    title === SITE.name
      ? SITE.name
      : path === '/'
        ? `${SITE.name} - ${title}`
        : `${title} | ${SITE.name}`;

  const schemas: Record<string, unknown>[] = buildJsonLd({
    title,
    description,
    path,
    type,
    features,
    price,
  });
  if (jsonLd) schemas.push(...(Array.isArray(jsonLd) ? jsonLd : [jsonLd]));

  return {
    title: fullTitle,
    description,
    canonical: `${SITE.url}${path}`,
    ogImage: image || SITE.ogImage,
    noindex,
    schemas,
  };
}
