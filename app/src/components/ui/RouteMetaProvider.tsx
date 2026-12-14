/**
 * RouteMetaProvider — Automatically applies per-route SEO metadata.
 *
 * Drop this once in App.jsx and every route gets unique <title>,
 * <meta description>, Open Graph tags, and JSON-LD structured data
 * without touching individual page components.
 *
 * For pages that already have their own <PageMeta> (Homepage, Pricing,
 * GrantOrchestrator, Claim), the page-level Helmet takes precedence
 * over the route-level one due to react-helmet-async's nesting behavior.
 * The prerender's side channel (window.__ROUTE_META__) has no nesting, so
 * every record from here is marked `fallback` and PageMeta refuses to let
 * it replace a page's own record for the same route.
 */
import { useLocation } from 'react-router';
import PageMeta from '@components/ui/PageMeta';
import SEO_CONFIG from '@config/seo';

const RouteMetaProvider = () => {
  const { pathname } = useLocation();

  // Find the matching SEO config for this route
  // First try exact match, then try prefix match for dynamic routes
  const config =
    SEO_CONFIG[pathname] ||
    SEO_CONFIG[Object.keys(SEO_CONFIG).find((key) => key !== '/' && pathname.startsWith(key))];

  // If no config found, use a sensible default
  if (!config) {
    return (
      <PageMeta
        title="Mind Light"
        description="The operating system for nonprofit organizations. AI-powered tools for grant writing, donor management, fundraising, and operations."
        path={pathname}
        type="page"
        fallback
      />
    );
  }

  return (
    <PageMeta
      title={config.title}
      description={config.description}
      path={pathname}
      type={config.type || 'page'}
      features={config.features}
      price={config.price}
      noindex={config.noindex}
      fallback
    />
  );
};

export default RouteMetaProvider;
