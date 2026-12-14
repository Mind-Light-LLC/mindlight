import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '@contexts/AuthContext';

const AuthNavigationBridge = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleOpenAuth = () => {
      const onLoginPath = location.pathname === '/login';
      if (user || onLoginPath) return;

      navigate('/login', {
        replace: false,
        state: { from: location },
      });
    };

    window.addEventListener('open-auth-modal', handleOpenAuth);
    return () => window.removeEventListener('open-auth-modal', handleOpenAuth);
  }, [location, navigate, user]);

  return null;
};

export default AuthNavigationBridge;
