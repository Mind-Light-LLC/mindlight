import React from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { hasPendingClaimInStorage, resolveDashboardAccess } from '@lib/dashboardAccess';
import { clearAuthHandoff } from '@lib/auth/authHandoff';
import { readActiveWorkspaceId } from '@lib/auth/activeWorkspace';

const DashboardAccessRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading: authLoading } = useAuth();
  const { profile, profileLoading } = useProfile();
  const { id } = useParams<{ id?: string }>();
  const location = useLocation();

  // Block only until we have a profile row for access checks. Re-fetches must not
  // blank the whole dashboard (window focus / background refresh).
  if (authLoading || (profileLoading && !profile)) {
    return (
      <div
        data-testid="dashboard-access-loading"
        aria-busy="true"
        style={{
          minHeight: '100dvh',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          background: 'var(--ml-color-bg-app, #faf8f4)',
          color: '#1c1917',
          fontFamily: '"Manrope", sans-serif',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            style={{ animation: 'spin 0.85s linear infinite', flexShrink: 0 }}
          >
            <circle cx="12" cy="12" r="9" stroke="rgba(212, 175, 55, 0.28)" strokeWidth="2.5" />
            <path
              d="M12 3a9 9 0 0 1 9 9"
              stroke="#D4AF37"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <span
            style={{
              fontSize: '0.9375rem',
              fontWeight: 500,
              lineHeight: 1.5,
              color: '#514c47',
            }}
          >
            Opening your workspace...
          </span>
        </div>
      </div>
    );
  }

  const access = resolveDashboardAccess({
    user,
    profile,
    requestedNonprofitId: id,
    hasPendingClaim: hasPendingClaimInStorage(),
    lastActiveNonprofitId: readActiveWorkspaceId(),
  });

  if (access.outcome === 'allow') {
    return <>{children}</>;
  }

  clearAuthHandoff();
  return <Navigate to={access.redirectTo || '/access-retry'} state={{ from: location }} replace />;
};

export default DashboardAccessRoute;
