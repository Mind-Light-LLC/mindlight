import React from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';

/** Align route gates with `profiles.user_type` (legacy code used `admin`). */
const normalizeRouteRole = (role: string) => (role === 'admin' ? 'platform_admin' : role);

const ProtectedRoute = ({
  children,
  requiredRole,
  requiredDomain,
}: {
  children: React.ReactNode;
  requiredRole?: string;
  requiredDomain?: string;
}) => {
  const { user, profile, loading, userType } = useAuth();
  const { profileLoading } = useProfile();
  const location = useLocation();

  if (loading) {
    return (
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
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Role-based access check
  if (requiredRole) {
    // Auth `loading` flips false before profile fetch finishes; avoid denying platform_admin on first paint.
    if (profileLoading) {
      return (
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
          <div
            style={{ color: '#FFFFFF', fontFamily: 'Manrope, sans-serif', letterSpacing: '4px' }}
          >
            Verifying Access...
          </div>
        </div>
      );
    }

    // profile.user_type is the single source of truth (resolved by DB trigger)
    const effectiveRole = profile?.user_type || userType;
    const requiredNormalized = normalizeRouteRole(requiredRole);

    // Platform admins can access everything
    if (effectiveRole === 'platform_admin') {
      return children;
    }

    if (effectiveRole !== requiredNormalized) {
      console.warn(
        `Access denied: role "${effectiveRole}" cannot access route requiring "${requiredRole}" (${requiredNormalized})`,
      );
      return (
        <Navigate
          to="/"
          replace
          state={{ accessDeniedRole: requiredNormalized, from: location.pathname }}
        />
      );
    }
  }

  // Domain-based access check
  if (requiredDomain && user?.email) {
    if (!user.email.toLowerCase().endsWith(requiredDomain.toLowerCase())) {
      console.warn(
        `Access denied: email domain for "${user.email}" does not match "${requiredDomain}"`,
      );
      return <Navigate to="/" replace />;
    }
  }

  return children;
};

export default ProtectedRoute;
