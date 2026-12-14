import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useUnsavedChanges } from '@contexts/UnsavedChangesContext';

/**
 * Custom hook for all DashboardFrame state management and handlers.
 */
const useDashboard = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [isSandboxHovered, setIsSandboxHovered] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // Close user menu when clicking outside. SceneRail and V8RailFooter render both a
  // desktop UserMenu and a hidden mobile .phoneBar UserMenu sharing userMenuRef, so
  // React points userMenuRef.current at the second instance. Treat any
  // [data-user-menu-root="true"] subtree as inside so desktop mousedown does not
  // close the switcher before click fires.
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('[data-user-menu-root="true"]')) {
        return;
      }
      if (
        document.querySelector('[data-user-menu-root="true"]') ||
        (userMenuRef.current && target instanceof Node && !userMenuRef.current.contains(target))
      ) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [confirmLogoutModalOpen, setConfirmLogoutModalOpen] = useState(false);
  const { unsavedItems } = useUnsavedChanges();

  // Idle auto-logout removed (founder direction 2026-06-18): the workspace no
  // longer signs you out after inactivity. To reintroduce a session policy for
  // production, re-wire `useSessionIdleTimeout` here (the hook is retained).

  const handleLogoutRequest = () => {
    // Always confirm log out
    setConfirmLogoutModalOpen(true);
  };

  const proceedWithLogout = async () => {
    try {
      await signOut({ redirectTo: '/logged-out' });
    } catch (err) {
      console.error('Logout error:', err);
      navigate('/');
    }
  };

  return {
    user,
    navigate,
    collapsed,
    setCollapsed,
    isSandboxHovered,
    setIsSandboxHovered,
    userMenuOpen,
    setUserMenuOpen,
    userMenuRef,
    handleLogout: handleLogoutRequest,
    confirmLogoutModalOpen,
    setConfirmLogoutModalOpen,
    proceedWithLogout,
    unsavedItems,
  };
};

export default useDashboard;
