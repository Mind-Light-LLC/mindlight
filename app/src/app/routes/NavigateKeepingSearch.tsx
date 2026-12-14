import { Navigate, useLocation } from 'react-router';

/**
 * Redirect that keeps the query string.
 *
 * Invitation emails link to /join?token=..., and the onboarding chain reads
 * `token` from the URL to load the invite. A bare <Navigate to="/onboarding" />
 * drops the search string, so the invitee arrives tokenless and acceptance can
 * never run.
 */
export function NavigateKeepingSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}
