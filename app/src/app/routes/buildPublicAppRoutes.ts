import type { PublicAppRoute } from '@/app/routes/types';
import { buildHomeMapWorkRoutes } from '@/app/routes/homeMapWorkRoutes';
import { buildDashboardAndAuthRoutes } from '@/app/routes/dashboardAndAuthRoutes';
import { buildProtectedProductRoutes } from '@/app/routes/protectedProductRoutes';
import { buildPricingAndSolutionsRoutes } from '@/app/routes/pricingAndSolutionsRoutes';
import { buildLegalEventsMarketingRoutes } from '@/app/routes/legalEventsMarketingRoutes';
import { buildShowcaseAndUtilityRoutes } from '@/app/routes/showcaseAndUtilityRoutes';
import { buildPublicGivingRoutes } from '@/app/routes/buildPublicGivingRoutes';

/**
 * Composes the public-site route table. Order only matters for readability;
 * React Router still matches the most specific path.
 *
 * Takes no inputs on purpose: the table is static. Org-directory data used to
 * be threaded through here (RouteBuildContext), but no route element ever
 * consumed it, and the plumbing made AppContent rebuild every route on each
 * incremental page of the /map directory fetch. Route elements that need org
 * rows fetch them at their own mount points (DiscoveryMapShell, Homepage).
 */
export function buildPublicAppRoutes(): PublicAppRoute[] {
  return [
    ...buildHomeMapWorkRoutes(),
    ...buildDashboardAndAuthRoutes(),
    ...buildProtectedProductRoutes(),
    ...buildPricingAndSolutionsRoutes(),
    ...buildLegalEventsMarketingRoutes(),
    ...buildPublicGivingRoutes(),
    ...buildShowcaseAndUtilityRoutes(),
  ];
}
