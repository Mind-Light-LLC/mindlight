import React from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useDonorContext } from './hooks/useDonorContext';

export interface RequireDonorContextProps {
  children: React.ReactNode;
}

/** Same minimal dark screen ProtectedRoute uses; prevents donor UI flash. */
const VerifyingScreen = () => (
  <div
    style={{
      height: '100vh',
      width: '100%',
      background: '#0a0a0a',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <div style={{ color: '#FFFFFF', fontFamily: 'Manrope, sans-serif', letterSpacing: '4px' }}>
      Verifying Access...
    </div>
  </div>
);

/**
 * Route guard for the /giving workspace: requires auth AND donor context.
 * Signed-out goes to /login carrying state.from (mirrors ProtectedRoute);
 * signed-in without donor context goes to their dashboard when they have
 * one, else /map. Children render only once donor context is confirmed.
 */
const RequireDonorContext = ({ children }: RequireDonorContextProps) => {
  const { user, loading } = useAuth() as { user: { id: string } | null; loading: boolean };
  const { profileLoading } = useProfile() as { profileLoading: boolean };
  const location = useLocation();
  const donor = useDonorContext();

  if (loading || (user && (profileLoading || donor.status === 'loading'))) {
    return <VerifyingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (donor.status === 'none') {
    return <Navigate to={donor.redirectPath} replace />;
  }

  return <>{children}</>;
};

export default RequireDonorContext;
