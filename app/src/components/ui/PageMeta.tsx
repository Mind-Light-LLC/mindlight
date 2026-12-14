/**
 * PageMeta: Unified SEO + AI Agent Discoverability Component
 *
 * Handles per-page:
 * - <title> and <meta description>
 * - Open Graph tags (Facebook, LinkedIn, Reddit, Slack previews)
 * - Twitter Card tags
 * - Schema.org JSON-LD structured data (for AI agents & Google rich results)
 * - Canonical URLs
 *
 * Usage:
 *   <PageMeta
 *     title="AI Grant Writer for Nonprofits"
 *     description="Find, match, and write federal and foundation grants with AI assistance."
 *     path="/grant-orchestrator"
 *     type="product"
 *   />
 */
import { Helmet } from 'react-helmet-async';
import defaultOgImageAsset from '@assets/images/og-image.png';
import { publishRouteMeta, type RouteMetaTarget } from '@lib/routeMetaChannel';
import { SITE, resolvePageMeta, type PageMetaInput } from '../../lib/pageMetaRecord';

const DEFAULT_OG_IMAGE_URL = defaultOgImageAsset.startsWith('http')
  ? defaultOgImageAsset
  : `${SITE.url}${defaultOgImageAsset.startsWith('/') ? '' : '/'}${defaultOgImageAsset}`;

interface PageMetaProps extends PageMetaInput {
  /** The shell's route-level default (RouteMetaProvider); see lib/routeMetaChannel.ts. */
  fallback?: boolean;
}

const PageMeta: React.FC<PageMetaProps> = ({ fallback = false, ...input }) => {
  // The resolved head lives in pageMetaRecord.ts so the build can write the same
  // one for a generated profile page without rendering this component.
  const {
    title: fullTitle,
    description,
    canonical,
    ogImage,
    noindex,
    schemas,
  } = resolvePageMeta(input);
  const isDefaultOgImage = ogImage === SITE.ogImage;
  const resolvedOgImage = isDefaultOgImage ? DEFAULT_OG_IMAGE_URL : ogImage;

  // Stash the resolved meta so the build-time prerender can apply it to the DOM
  // deterministically before snapshotting. react-helmet-async does not reliably
  // commit route-level <meta>/<script> for pages whose only source is the shared
  // RouteMetaProvider, so the prerender reads this instead of trusting the head.
  // A fallback never overwrites a page's own record for the route (routeMetaChannel).
  if (typeof window !== 'undefined') {
    publishRouteMeta(
      window as unknown as RouteMetaTarget,
      {
        title: fullTitle,
        description,
        canonical,
        ogImage: resolvedOgImage,
        noindex,
        schemas,
        fallback,
      },
      window.location.pathname,
    );
  }

  return (
    <Helmet>
      {/* Core */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {noindex && <meta name="robots" content="noindex,nofollow" />}

      {/* Open Graph */}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={resolvedOgImage} />
      {isDefaultOgImage && <meta property="og:image:type" content="image/png" />}
      {isDefaultOgImage && <meta property="og:image:width" content="1200" />}
      {isDefaultOgImage && <meta property="og:image:height" content="630" />}
      <meta property="og:image:alt" content={fullTitle} />
      <meta property="og:site_name" content={SITE.name} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={resolvedOgImage} />
      <meta name="twitter:image:alt" content={fullTitle} />

      {/* JSON-LD Structured Data for AI agent discoverability */}
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
};

export default PageMeta;
export { SITE };
