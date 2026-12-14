/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';
import { OpenSourceDocsPage, SolutionLandingPage } from '@features/simple-landing';
import { lazyNamedRoute, lazyRoute } from '@/app/routes/lazyRoute';
import type { PublicAppRoute } from '@/app/routes/types';

type SolutionsMod = typeof import('@config/marketingSolutionsLazyRoutes');
const loadSolutions = () => import('@config/marketingSolutionsLazyRoutes');
const lazySolution = <K extends keyof SolutionsMod>(key: K) =>
  lazyNamedRoute<SolutionsMod, K, Record<string, never>>(loadSolutions, key);

const PricingPage = lazySolution('PricingPage');
const OurData = lazyRoute(() => import('@features/intelligence/OurData'));
const DiscoveryMapPage = lazySolution('DiscoveryMapPage');
const ChangelogPage = lazySolution('ChangelogPage');
const WhyTrustUs = lazySolution('WhyTrustUs');
const AboutUs = lazySolution('AboutUs');
const BrandIdentityPage = lazySolution('BrandIdentityPage');
const MeetPhilPage = lazySolution('MeetPhilPage');
const GrantsProductPage = lazySolution('GrantsProductPage');
const DonorsProductPage = lazySolution('DonorsProductPage');
const ProgramsProductPage = lazySolution('ProgramsProductPage');
const FinancesProductPage = lazySolution('FinancesProductPage');

export function buildPricingAndSolutionsRoutes(): PublicAppRoute[] {
  return [
    { path: '/pricing', element: <PricingPage /> },
    {
      path: '/docs',
      element: (
        <ViewErrorBoundary viewName="Docs">
          <OpenSourceDocsPage />
        </ViewErrorBoundary>
      ),
    },
    { path: '/solutions/nonprofits', element: <SolutionLandingPage slug="nonprofits" /> },
    { path: '/solutions/funders', element: <SolutionLandingPage slug="funders" /> },
    { path: '/solutions/communities', element: <SolutionLandingPage slug="communities" /> },
    { path: '/our-data', element: <OurData /> },
    { path: '/discovery-map', element: <DiscoveryMapPage /> },
    { path: '/changelog', element: <ChangelogPage /> },
    { path: '/why-trust-us', element: <WhyTrustUs /> },
    { path: '/about', element: <AboutUs /> },
    { path: '/brand-identity', element: <BrandIdentityPage /> },
    { path: '/meet-phil', element: <MeetPhilPage /> },
    { path: '/product/grants', element: <GrantsProductPage /> },
    { path: '/product/donors', element: <DonorsProductPage /> },
    { path: '/product/programs', element: <ProgramsProductPage /> },
    { path: '/product/finances', element: <FinancesProductPage /> },
  ];
}
