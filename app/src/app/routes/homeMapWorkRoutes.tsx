/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import { Navigate } from 'react-router';
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';
import { SimpleNonprofitLanding } from '@features/simple-landing';
import { lazyNamedRoute, lazyRoute } from '@/app/routes/lazyRoute';
import type { PublicAppRoute } from '@/app/routes/types';

const DiscoveryMapShell = lazyNamedRoute<
  typeof import('@features/map'),
  'DiscoveryMapShell',
  Record<string, never>
>(() => import('@features/map'), 'DiscoveryMapShell');
const TextPhilVerifyPage = lazyNamedRoute<
  typeof import('@features/verify-phone'),
  'TextPhilVerifyPage',
  Record<string, never>
>(() => import('@features/verify-phone'), 'TextPhilVerifyPage');
const VerifyWalletPassPage = lazyNamedRoute<
  typeof import('@features/wallet-pass-view'),
  'VerifyWalletPassPage',
  Record<string, never>
>(() => import('@features/wallet-pass-view'), 'VerifyWalletPassPage');
const BeneficiaryPhoneApprovalPage = lazyNamedRoute<
  typeof import('@features/beneficiary-verify'),
  'BeneficiaryPhoneApprovalPage',
  Record<string, never>
>(() => import('@features/beneficiary-verify'), 'BeneficiaryPhoneApprovalPage');
const PublicVerificationPage = lazyNamedRoute<
  typeof import('@/features/trust'),
  'PublicVerificationPage',
  Record<string, never>
>(() => import('@/features/trust'), 'PublicVerificationPage');
const NonprofitProfilePage = lazyNamedRoute<
  typeof import('@features/discovery-public'),
  'NonprofitProfilePage',
  Record<string, never>
>(() => import('@features/discovery-public'), 'NonprofitProfilePage');
// The public, no-login volunteer page. `:orgRef` is a nonprofit id or a name
// slug, resolved the same way /nonprofit/:id resolves its parameter. This is
// the address the workspace's Promote subtab hands out, and until T082 it was
// printed on a card while no route served it.
const VolunteerSignupPage = lazyNamedRoute<
  typeof import('@features/volunteer-public'),
  'VolunteerSignupPage',
  Record<string, never>
>(() => import('@features/volunteer-public'), 'VolunteerSignupPage');
// /how-we-work is the public Learn more page about Phil and the workspace.
const LearnMorePage = lazyNamedRoute<
  typeof import('@features/learn-more'),
  'LearnMorePage',
  Record<string, never>
>(() => import('@features/learn-more'), 'LearnMorePage');
const Contact = lazyRoute(() => import('@features/marketing/Contact'));
const Services = lazyRoute(() => import('@features/marketing/WhyVideo'));

/**
 * The homepage is the nonprofit find-your-workspace entry (SimpleNonprofitLanding).
 *
 * Restored 2026-11-19 after retiring the October 2026 lighthouse concept page.
 * /map is unaffected and still serves DiscoveryMapShell.
 */
export function buildHomeMapWorkRoutes(): PublicAppRoute[] {
  return [
    {
      path: '/',
      element: (
        <ViewErrorBoundary viewName="Home">
          <SimpleNonprofitLanding />
        </ViewErrorBoundary>
      ),
    },
    {
      path: '/verify-phone',
      element: (
        <ViewErrorBoundary viewName="Verify Phone">
          <TextPhilVerifyPage />
        </ViewErrorBoundary>
      ),
    },
    {
      path: '/map',
      element: (
        <ViewErrorBoundary viewName="Discovery Map">
          <DiscoveryMapShell />
        </ViewErrorBoundary>
      ),
    },
    { path: '/donormap', element: <Navigate to="/map" replace /> },
    // Video production showcase retired; render Contact directly until
    // scripts/tools/seo/publicRoutes.mjs removes /work and /work-with-us.
    { path: '/work', element: <Contact /> },
    { path: '/documentaries', element: <Navigate to="/contact" replace /> },
    {
      path: '/how-we-work',
      element: (
        <ViewErrorBoundary viewName="Learn more">
          <LearnMorePage />
        </ViewErrorBoundary>
      ),
    },
    {
      path: '/nonprofit/:id',
      element: <NonprofitProfilePage />,
    },
    {
      path: '/volunteer/:orgRef',
      element: (
        <ViewErrorBoundary viewName="Volunteer">
          <VolunteerSignupPage />
        </ViewErrorBoundary>
      ),
    },
    {
      path: '/verify/eligibility/:token',
      element: (
        <ViewErrorBoundary viewName="Verify Eligibility">
          <BeneficiaryPhoneApprovalPage />
        </ViewErrorBoundary>
      ),
    },
    {
      path: '/verify/pass/:platform/:serial',
      element: (
        <ViewErrorBoundary viewName="Wallet Pass">
          <VerifyWalletPassPage />
        </ViewErrorBoundary>
      ),
    },
    { path: '/verify/:ein', element: <PublicVerificationPage /> },
    { path: '/why-video', element: <Services /> },
    { path: '/contact', element: <Contact /> },
    { path: '/work-with-us', element: <Contact /> },
    // Film invoicing retired 2026-10-19; links in sent invoice emails land on Contact.
    { path: '/work-with-us/invoices', element: <Navigate to="/contact" replace /> },
  ];
}
