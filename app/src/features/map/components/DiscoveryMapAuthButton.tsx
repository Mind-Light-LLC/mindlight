import { useCallback, useEffect, useRef } from 'react';
import { LogIn } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth, useUserRole } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { mergeLocalFavoritesToProfile } from '@lib/auth/mergeLocalFavorites';
import { resolveDashboardUrlFromProfile, hasDashboardWorkspace } from '@lib/auth/personaNavigation';
import { resolveDiscoveryPersonaLens } from '../utils/discoveryPersonaLens';
import styles from '../DiscoveryMap.module.css';

export interface DiscoveryMapAuthButtonProps {
  onOpenSignIn: () => void;
}

export function DiscoveryMapAuthButton({ onOpenSignIn }: DiscoveryMapAuthButtonProps) {
  const { user, signOut } = useAuth();
  const { profile } = useProfile();
  const { isDonor } = useUserRole();
  const mergedFavoritesRef = useRef(false);

  useEffect(() => {
    if (!user?.id || !profile?.id || !isDonor || mergedFavoritesRef.current) return;
    mergedFavoritesRef.current = true;
    void mergeLocalFavoritesToProfile(user.id);
  }, [user?.id, profile?.id, isDonor]);

  const handleSignOut = useCallback(async () => {
    await signOut();
  }, [signOut]);

  if (!user) {
    return (
      <button
        type="button"
        className={`${styles.mapAuthButton} discoveryGlassPanel discoveryGlassPill`}
        onClick={onOpenSignIn}
        aria-label="Sign in"
      >
        <LogIn size={16} className={styles.mapAuthButtonIcon} aria-hidden />
        Sign in
      </button>
    );
  }

  if (hasDashboardWorkspace(profile)) {
    const dashUrl = resolveDashboardUrlFromProfile(profile);
    return (
      <Link
        to={dashUrl}
        className={`${styles.mapAuthButton} discoveryGlassPanel discoveryGlassPill`}
      >
        Dashboard
      </Link>
    );
  }

  // Funder-intent viewers (no workspace) read "Portfolio" and land on the
  // funder placeholder (the donor guard would bounce them); donors keep
  // "My giving" and land on the /giving workspace.
  const isFunderLens = resolveDiscoveryPersonaLens(profile) === 'funder';
  const givingTarget = isFunderLens ? '/funder' : '/giving';
  const givingLabel = isFunderLens ? 'Portfolio' : 'My giving';

  return (
    <div className={styles.mapAuthCluster}>
      <Link
        to={givingTarget}
        className={`${styles.mapAuthButton} discoveryGlassPanel discoveryGlassPill`}
      >
        {givingLabel}
      </Link>
      <Link to="/billing" className={styles.mapAuthButtonSecondary}>
        Billing
      </Link>
      <button
        type="button"
        className={styles.mapAuthButtonGhost}
        onClick={() => void handleSignOut()}
        aria-label="Sign out"
      >
        Out
      </button>
    </div>
  );
}
