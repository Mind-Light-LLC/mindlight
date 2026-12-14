import React, { useEffect, useRef } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { setMonitoringOrganization } from '@lib/monitoring';

/**
 * Sits inside BOTH UserProfileProvider and AuthProvider.
 * Reads the authenticated user and syncs their userId into the
 * already-mounted UserProfileProvider so it can fetch the profile.
 */
export function ProfileSync({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { fetchProfile, clearProfile } = useProfile();
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const profilePrimedRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (user?.id) {
      if (lastSyncedUserIdRef.current !== user.id) {
        lastSyncedUserIdRef.current = user.id;
        profilePrimedRef.current = false;
      }
      const silent = profilePrimedRef.current;
      void fetchProfile(user.id, { silent }).then((row) => {
        if (row) {
          profilePrimedRef.current = true;
          const npId =
            typeof (row as { nonprofit_id?: unknown }).nonprofit_id === 'string'
              ? (row as { nonprofit_id: string }).nonprofit_id || null
              : null;
          if (npId) setMonitoringOrganization(npId);
        }
      });
    } else {
      lastSyncedUserIdRef.current = null;
      profilePrimedRef.current = false;
      clearProfile();
    }
  }, [user?.id, authLoading, fetchProfile, clearProfile]);

  return <>{children}</>;
}
