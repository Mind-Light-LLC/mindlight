/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import { Navigate } from 'react-router';
import { lazyNamedRoute, lazyRoute } from '@/app/routes/lazyRoute';
import { NavigateToDashboardTab } from '@/app/routes/dashboardDoor';
import { withDashboardAccess, withProtectedRoute } from '@/app/routes/guards';
import type { PublicAppRoute } from '@/app/routes/types';

const BillingPage = lazyRoute(() => import('@features/billing'));
const TicketWalletPage = lazyNamedRoute<
  typeof import('@features/tickets'),
  'TicketWalletPage',
  Record<string, never>
>(() => import('@features/tickets'), 'TicketWalletPage');
const TicketOrderPage = lazyNamedRoute<
  typeof import('@features/tickets'),
  'TicketOrderPage',
  Record<string, never>
>(() => import('@features/tickets'), 'TicketOrderPage');
const EventCheckInPage = lazyNamedRoute<
  typeof import('@features/tickets'),
  'EventCheckInPage',
  Record<string, never>
>(() => import('@features/tickets'), 'EventCheckInPage');
const ContentPreviewPage = lazyNamedRoute<
  typeof import('@features/donors'),
  'ContentPreviewPage',
  Record<string, never>
>(() => import('@features/donors'), 'ContentPreviewPage');
const GivingWorkspacePage = lazyNamedRoute<
  typeof import('@features/donor-hub'),
  'GivingWorkspacePage',
  Record<string, never>
>(() => import('@features/donor-hub'), 'GivingWorkspacePage');
const PhilLlmHealthRoute = lazyNamedRoute<
  typeof import('@/features/admin-telemetry'),
  'PhilLlmHealthRoute',
  Record<string, never>
>(() => import('@/features/admin-telemetry'), 'PhilLlmHealthRoute');
const WhiteGloveRoute = lazyNamedRoute<
  typeof import('@/features/white-glove'),
  'WhiteGloveRoute',
  Record<string, never>
>(() => import('@/features/white-glove'), 'WhiteGloveRoute');
const MissionLedgerReviewRoute = lazyNamedRoute<
  typeof import('@features/mission-ledger'),
  'MissionLedgerReviewRoute',
  Record<string, never>
>(() => import('@features/mission-ledger'), 'MissionLedgerReviewRoute');

export function buildProtectedProductRoutes(): PublicAppRoute[] {
  return [
    // Retired standalone pages fold into their workspace tab.
    {
      path: '/my-work',
      element: withProtectedRoute(<NavigateToDashboardTab tab="home" />),
    },
    {
      path: '/billing',
      element: withProtectedRoute(<BillingPage />),
    },
    {
      path: '/tickets',
      element: withProtectedRoute(<TicketWalletPage />),
    },
    {
      path: '/tickets/:orderId',
      element: withProtectedRoute(<TicketOrderPage />),
    },
    {
      path: '/tax-documents',
      element: withProtectedRoute(<Navigate to="/dashboard?tab=financials:tax" replace />),
    },
    {
      path: '/event/:id/check-in',
      element: withProtectedRoute(<EventCheckInPage />),
    },
    {
      path: '/impact-portfolio',
      element: withProtectedRoute(<NavigateToDashboardTab tab="programs" />),
    },
    {
      // RequireDonorContext (inside the page) handles both auth and donor
      // context: one loading screen, one redirect decision.
      path: '/giving/*',
      element: <GivingWorkspacePage />,
    },
    {
      // Defense in depth: the route uses withProtectedRoute (any signed-in
      // user) and PhilLlmHealthRoute itself enforces the nonprofit_team role
      // gate via is_phil_llm_health_viewer. This pattern allows any nonprofit
      // admin to reach the page without requiring the platform-admin role.
      path: '/admin/phil-llm-health',
      element: withProtectedRoute(<PhilLlmHealthRoute />),
    },
    {
      // Platform-admin only: the white-glove onboarding console (find an org,
      // enrich + seed its workspace, invite the real user). requiredRole
      // 'platform_admin' resolves against profiles.user_type in ProtectedRoute;
      // server-side authorization (RLS is_admin, edge tier checks) backs it up.
      path: '/admin/white-glove',
      element: withProtectedRoute(<WhiteGloveRoute />, 'platform_admin'),
    },
    {
      path: '/content-preview/:nonprofitId/:runId',
      element: withDashboardAccess(<ContentPreviewPage />),
    },
    {
      // "Review your starter Ledger". The bootstrapper composes mission,
      // pillars, aspirations, and voice profile from public data and marks the
      // run pending_review; this is where a human keeps, edits, or discards it.
      // withDashboardAccess scopes the route to the org's workspace users, and
      // the four Ledger tables enforce membership again at the RLS layer.
      path: '/mission-ledger/:nonprofitId/review',
      element: withDashboardAccess(<MissionLedgerReviewRoute />),
    },
  ];
}
