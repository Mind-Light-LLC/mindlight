/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import { Navigate, useParams } from 'react-router';
import { ProtectedRoute } from '@features/auth';
import { lazyNamedRoute, lazyRoute } from '@/app/routes/lazyRoute';
import { NavigateKeepingSearch } from '@/app/routes/NavigateKeepingSearch';
import { DashboardDoor, NavigateToDashboardDoor } from '@/app/routes/dashboardDoor';
import { withProtectedRoute } from '@/app/routes/guards';
import type { PublicAppRoute } from '@/app/routes/types';

const LoginPage = lazyNamedRoute<
  typeof import('@features/auth'),
  'LoginPage',
  Record<string, never>
>(() => import('@features/auth'), 'LoginPage');
const CreateAccountPage = lazyNamedRoute<
  typeof import('@features/auth'),
  'CreateAccountPage',
  Record<string, never>
>(() => import('@features/auth'), 'CreateAccountPage');
const WorkspaceAccessPendingPage = lazyNamedRoute<
  typeof import('@features/auth'),
  'WorkspaceAccessPendingPage',
  Record<string, never>
>(() => import('@features/auth'), 'WorkspaceAccessPendingPage');
const WorkspaceAccessRetryPage = lazyNamedRoute<
  typeof import('@features/auth'),
  'WorkspaceAccessRetryPage',
  Record<string, never>
>(() => import('@features/auth'), 'WorkspaceAccessRetryPage');
const NoWorkspacePage = lazyNamedRoute<
  typeof import('@features/auth'),
  'NoWorkspacePage',
  Record<string, never>
>(() => import('@features/auth'), 'NoWorkspacePage');
const LogoutScreen = lazyNamedRoute<
  typeof import('@features/auth'),
  'LogoutScreen',
  Record<string, never>
>(() => import('@features/auth'), 'LogoutScreen');
const ResetPassword = lazyNamedRoute<
  typeof import('@features/auth'),
  'ResetPassword',
  Record<string, never>
>(() => import('@features/auth'), 'ResetPassword');
const WelcomePackage = lazyRoute(() => import('@/pages/WelcomePackage'));
const GoogleAuthCallback = lazyRoute(() => import('@/pages/GoogleAuthCallback'));
const AuthOAuthCallback = lazyRoute(() => import('@/pages/AuthOAuthCallback'));
const AuthSsoCallback = lazyRoute(() => import('@/pages/AuthSsoCallback'));
const QuickBooksAuthCallback = lazyRoute(() => import('@/pages/QuickBooksAuthCallback'));
const HubSpotAuthCallback = lazyRoute(() => import('@/pages/HubSpotAuthCallback'));
const ProviderOAuthCallback = lazyRoute(() => import('@/pages/ProviderOAuthCallback'));

/**
 * Frictionless entry (WS1): new accounts skip the retired verification wizard
 * and land directly in their workspace.
 */
function WorkspaceVerificationGuard() {
  const { nonprofitId } = useParams<{ nonprofitId: string }>();
  return <Navigate to={`/dashboard/${nonprofitId ?? ''}`} replace />;
}

export function buildDashboardAndAuthRoutes(): PublicAppRoute[] {
  return [
    // One dashboard door (2026-10-27). /manage/:id and /dashboard-v2 below fold
    // into it, keeping query and fragment. A uuid :id is the public alias and
    // is resolved to the text id before the membership check (dashboardDoor.tsx).
    {
      path: '/manage/:id',
      element: <NavigateToDashboardDoor withId />,
    },
    {
      path: '/dashboard/:id',
      element: <DashboardDoor />,
    },
    {
      path: '/dashboard',
      element: <DashboardDoor />,
    },
    // Nonprofit claim/join intents route to the single onboarding path,
    // preserving `?token=`/`?org=` so the invited-user leg can read them.
    {
      path: '/pending-claim',
      element: <NavigateKeepingSearch to="/onboarding" />,
    },
    {
      path: '/join',
      element: <NavigateKeepingSearch to="/onboarding" />,
    },
    {
      path: '/claim',
      element: <NavigateKeepingSearch to="/onboarding" />,
    },
    { path: '/dashboard-v2', element: <NavigateToDashboardDoor /> },
    // The quote login page is the one login surface (founder decision 2026-06-10).
    // The previous redirect to /map?auth=open targeted the deleted community auth
    // modal and, after that deletion, produced a redirect cycle with
    // AuthNavigationBridge (login -> map -> open-auth-modal -> login).
    { path: '/login', element: <LoginPage /> },
    { path: '/create-account', element: <CreateAccountPage /> },
    { path: '/onboarding', element: <CreateAccountPage /> },
    {
      // Funder portal retired; route legacy /funder links to the workspace door.
      path: '/funder/*',
      element: <Navigate to="/dashboard" replace />,
    },
    {
      path: '/workspace-verification/:nonprofitId',
      element: withProtectedRoute(<WorkspaceVerificationGuard />),
    },
    { path: '/access-pending', element: withProtectedRoute(<WorkspaceAccessPendingPage />) },
    { path: '/access-help', element: <Navigate to="/access-retry" replace /> },
    { path: '/access-retry', element: withProtectedRoute(<WorkspaceAccessRetryPage />) },
    // Not a failure surface. Where an identity with no nonprofit workspace, and
    // no business having one, is told so instantly. See NoWorkspacePage.
    { path: '/no-workspace', element: withProtectedRoute(<NoWorkspacePage />) },
    { path: '/logged-out', element: <LogoutScreen /> },
    { path: '/reset-password', element: <ResetPassword /> },
    { path: '/auth/google/callback', element: <GoogleAuthCallback /> },
    { path: '/auth/oauth/callback', element: <AuthOAuthCallback /> },
    // Enterprise SAML return leg. `signInWithSsoAuth` has pointed the IdP here since
    // 2026-08-04; the route itself did not exist until 2026-08-25, so every SSO
    // redirect 404'd. Public by design: the session does not exist until this page
    // reads it, so a guard here would bounce the very user it is meant to admit.
    { path: '/auth/sso/callback', element: <AuthSsoCallback /> },
    { path: '/auth/quickbooks/callback', element: <QuickBooksAuthCallback /> },
    { path: '/auth/hubspot/callback', element: <HubSpotAuthCallback /> },
    {
      path: '/auth/mailchimp/callback',
      element: <ProviderOAuthCallback provider="mailchimp" label="Mailchimp" accent="#FFE01B" />,
    },
    {
      path: '/auth/blackbaud/callback',
      element: <ProviderOAuthCallback provider="blackbaud" label="Blackbaud" accent="#004F71" />,
    },
    {
      // Financial Edge NXT shares the Blackbaud OAuth app but needs its own
      // callback path: the signed state carries no provider, so the route IS
      // what tells the exchange which connector row to bind the tokens to.
      path: '/auth/financialedge/callback',
      element: (
        <ProviderOAuthCallback
          provider="financialedge"
          label="Financial Edge NXT"
          accent="#004F71"
        />
      ),
    },
    {
      path: '/auth/salesforce/callback',
      element: <ProviderOAuthCallback provider="salesforce" label="Salesforce" accent="#00A1E0" />,
    },
    {
      path: '/welcome',
      element: (
        <ProtectedRoute requiredDomain="@mindlight.studio">
          <WelcomePackage />
        </ProtectedRoute>
      ),
    },
  ];
}
